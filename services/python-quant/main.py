from typing import List, Literal, Optional
import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(
    title="ApexFlow Python Quant Microservice",
    description="Moteur vectorisé CVD, divergences d'absorption, FVG/Order Blocks IPDA et scoring de volatilité.",
    version="1.0.0",
)


class CandleInput(BaseModel):
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    delta: float
    cvd: float


class QuantAnalysisRequest(BaseModel):
    schema: str = Field(default="apexflow.quant.v1")
    symbol: str
    horizon: Literal["SCALP_M1_M5", "INTRADAY_M15_H1", "MTF_H4_M5"]
    candles: List[CandleInput]
    order_book_imbalance_pct: float = 0.0


class FvgZone(BaseModel):
    side: Literal["BULLISH", "BEARISH"]
    top: float
    bottom: float
    strength: float


class QuantAnalysisResponse(BaseModel):
    symbol: str
    horizon: str
    atr_pct: float
    cvd_slope: Literal["RISING", "FALLING", "FLAT"]
    cvd_divergence: Literal["BULLISH", "BEARISH", "NONE"]
    delta_zscore: float
    realized_volatility: float
    fvg_zones: List[FvgZone]
    quant_bias_score: float
    recommended_action: Literal["LONG", "SHORT", "NEUTRAL"]


@app.get("/health")
def health() -> dict:
    return {"ok": True, "service": "apexflow-python-quant"}


@app.post("/analyze", response_model=QuantAnalysisResponse)
def analyze_market(payload: QuantAnalysisRequest) -> QuantAnalysisResponse:
    df = pd.DataFrame([c.model_dump() for c in payload.candles])
    if df.empty or len(df) < 5:
        return QuantAnalysisResponse(
            symbol=payload.symbol,
            horizon=payload.horizon,
            atr_pct=0.0,
            cvd_slope="FLAT",
            cvd_divergence="NONE",
            delta_zscore=0.0,
            realized_volatility=0.0,
            fvg_zones=[],
            quant_bias_score=50.0,
            recommended_action="NEUTRAL",
        )

    # True Range & ATR %
    prev_close = df["close"].shift(1).fillna(df["open"])
    tr = np.maximum(
        df["high"] - df["low"],
        np.maximum(np.abs(df["high"] - prev_close), np.abs(df["low"] - prev_close)),
    )
    atr = float(tr.rolling(window=min(14, len(df))).mean().iloc[-1])
    last_close = float(df["close"].iloc[-1])
    atr_pct = round((atr / max(last_close, 1e-9)) * 100.0, 3)

    # Realized volatility (log returns std)
    log_ret = np.log(df["close"] / prev_close.replace(0, np.nan)).fillna(0.0)
    realized_vol = round(float(log_ret.std() * np.sqrt(len(df)) * 100.0), 3)

    # Delta Z-Score to detect institutional absorption / aggression spikes
    delta_std = float(df["delta"].std())
    delta_mean = float(df["delta"].mean())
    delta_z = (float(df["delta"].iloc[-1]) - delta_mean) / delta_std if delta_std > 1e-9 else 0.0

    # CVD slope & divergence
    recent = df.tail(6)
    prev = df.iloc[max(0, len(df) - 14) : max(1, len(df) - 6)]
    cvd_diff = float(recent["cvd"].iloc[-1] - recent["cvd"].iloc[0])
    cvd_slope: Literal["RISING", "FALLING", "FLAT"] = (
        "RISING" if cvd_diff > 150 else "FALLING" if cvd_diff < -150 else "FLAT"
    )

    cvd_div: Literal["BULLISH", "BEARISH", "NONE"] = "NONE"
    if len(prev) >= 3:
        if float(recent["low"].min()) < float(prev["low"].min()) and float(recent["cvd"].min()) > float(prev["cvd"].min()):
            cvd_div = "BULLISH"
        elif float(recent["high"].max()) > float(prev["high"].max()) and float(recent["cvd"].max()) < float(prev["cvd"].max()):
            cvd_div = "BEARISH"

    # Detect 3-candle Fair Value Gaps (FVG)
    fvgs: List[FvgZone] = []
    span = max(float(df["high"].max() - df["low"].min()), 1e-9)
    for i in range(len(df) - 1, 1, -1):
        c1 = df.iloc[i - 2]
        c3 = df.iloc[i]
        if float(c3["low"]) > float(c1["high"]):
            gap = float(c3["low"] - c1["high"])
            fvgs.append(
                FvgZone(
                    side="BULLISH",
                    top=float(c3["low"]),
                    bottom=float(c1["high"]),
                    strength=round(min(98.0, 60.0 + (gap / span) * 280.0), 1),
                )
            )
        elif float(c3["high"]) < float(c1["low"]):
            gap = float(c1["low"] - c3["high"])
            fvgs.append(
                FvgZone(
                    side="BEARISH",
                    top=float(c1["low"]),
                    bottom=float(c3["high"]),
                    strength=round(min(98.0, 60.0 + (gap / span) * 280.0), 1),
                )
            )
        if len(fvgs) >= 3:
            break

    # Aggregate quantitative score (0-100)
    score = 50.0
    score += np.clip(payload.order_book_imbalance_pct * 0.45, -18.0, 18.0)
    score += np.clip(delta_z * 6.0, -15.0, 15.0)
    if cvd_div == "BULLISH":
        score += 14.0
    elif cvd_div == "BEARISH":
        score -= 14.0
    score = round(float(np.clip(score, 0.0, 100.0)), 1)

    action: Literal["LONG", "SHORT", "NEUTRAL"] = (
        "LONG" if score >= 62 else "SHORT" if score <= 38 else "NEUTRAL"
    )

    return QuantAnalysisResponse(
        symbol=payload.symbol,
        horizon=payload.horizon,
        atr_pct=atr_pct,
        cvd_slope=cvd_slope,
        cvd_divergence=cvd_div,
        delta_zscore=round(delta_z, 2),
        realized_volatility=realized_vol,
        fvg_zones=fvgs,
        quant_bias_score=score,
        recommended_action=action,
    )

// src/pages/ForecastPage.jsx
import React, { useEffect, useState } from "react";
import API from "../api";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Area,
  Legend,
  Brush,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import LoadingSpinner from "../components/LoadingSpinner";

export default function ForecastPage() {
  const [datasetId, setDatasetId] = useState("");
  const [forecastData, setForecastData] = useState([]);
  const [loading, setLoading] = useState(true);

  // toggles
  const [showMA7, setShowMA7] = useState(true);
  const [showMA14, setShowMA14] = useState(true);
  const [showTrend, setShowTrend] = useState(false);
  const [showSeason, setShowSeason] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const latest = await API.getLatestDataset();
        if (latest.data?.id) {
          const id = String(latest.data.id);
          setDatasetId(id);
          await loadForecast(id);
        }
      } catch (e) {
        console.error("Forecast load error:", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function loadForecast(id) {
    try {
      const res = await API.getForecast(id);
      const f = res.data;

      const labels = f.labels || [];
      const forecast = f.forecast || f.values || [];
      const upper = f.upper || [];
      const lower = f.lower || [];
      const ma7 = f.ma7 || [];
      const ma14 = f.ma14 || [];
      const seasonal = f.seasonal || [];
      const trend = f.trend || [];

      const rows = labels.map((lab, idx) => ({
        date: lab,
        forecast: Number(forecast[idx] || 0),
        upper: Number(upper[idx] || 0),
        lower: Number(lower[idx] || 0),
        ma7: Number(ma7[idx] || 0),
        ma14: Number(ma14[idx] || 0),
        seasonal: Number(seasonal[idx] || 0),
        trend: Number(trend[idx] || 0),
      }));

      setForecastData(rows);
    } catch (e) {
      console.error("Forecast load failed:", e);
    }
  }

  return (
    <div className="content">
      <h1 style={{ marginBottom: 12 }}>AI Forecast</h1>

      {loading ? (
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <LoadingSpinner size={28} /> Loading forecast…
        </div>
      ) : (
        <>
          {/* ===================== Toggles ===================== */}
          <div
            className="card"
            style={{
              marginBottom: 16,
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <button
              className="btn"
              style={{ opacity: showMA7 ? 1 : 0.5 }}
              onClick={() => setShowMA7(!showMA7)}
            >
              Toggle MA-7
            </button>

            <button
              className="btn"
              style={{ opacity: showMA14 ? 1 : 0.5 }}
              onClick={() => setShowMA14(!showMA14)}
            >
              Toggle MA-14
            </button>

            <button
              className="btn"
              style={{ opacity: showTrend ? 1 : 0.5 }}
              onClick={() => setShowTrend(!showTrend)}
            >
              Toggle Trend
            </button>

            <button
              className="btn"
              style={{ opacity: showSeason ? 1 : 0.5 }}
              onClick={() => setShowSeason(!showSeason)}
            >
              Toggle Seasonal
            </button>
          </div>

          {/* ===================== Forecast Chart ===================== */}
          <div className="card">
            <h3>30-day Forecast</h3>

            <div style={{ height: 380 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={forecastData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" />

                  {/* X & Y axis */}
                  <XAxis dataKey="date" stroke="var(--muted)" minTickGap={8} />
                  <YAxis stroke="var(--muted)" />

                  <Tooltip />
                  <Legend />

                  {/* ---------- CONFIDENCE BAND ---------- */}
                  <Area
                    type="monotone"
                    dataKey="upper"
                    stroke={false}
                    fill="rgba(100,150,255,0.13)"
                    activeDot={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="lower"
                    stroke={false}
                    fill="rgba(100,150,255,0.13)"
                    activeDot={false}
                  />

                  {/* ---------- FORECAST LINE ---------- */}
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Forecast"
                    stroke="#4FC3F7"
                    strokeWidth={3}
                    dot={false}
                  />

                  {/* ---------- Optional Lines ---------- */}
                  {showMA7 && (
                    <Line
                      type="monotone"
                      dataKey="ma7"
                      name="MA-7"
                      stroke="#A5D6A7"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}

                  {showMA14 && (
                    <Line
                      type="monotone"
                      dataKey="ma14"
                      name="MA-14"
                      stroke="#FFB74D"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}

                  {showTrend && (
                    <Line
                      type="monotone"
                      dataKey="trend"
                      name="Trend"
                      stroke="#CE93D8"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}

                  {showSeason && (
                    <Line
                      type="monotone"
                      dataKey="seasonal"
                      name="Seasonality"
                      stroke="#81D4FA"
                      strokeDasharray="3 3"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}

                  {/* ---------- ZOOM CONTROL ---------- */}
                  <Brush
                    dataKey="date"
                    height={28}
                    stroke="var(--accent)"
                    travellerWidth={10}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Notes */}
          <div className="card" style={{ marginTop: 16 }}>
            <h3>Notes</h3>
            <p style={{ color: "var(--muted)" }}>
              Forecast includes EWMA smoothing, RandomForest variance-based
              confidence bands, STL seasonality, and optional moving averages.
              Use the zoom bar below the chart to inspect details.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

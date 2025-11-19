// frontend/src/pages/Dashboard.jsx
import React, { useEffect, useState, useRef } from "react";
import API from "../api";
import KPI from "../components/KPI";
import LoadingSpinner from "../components/LoadingSpinner";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Area,
  CartesianGrid,
} from "recharts";

export default function Dashboard() {
  const [datasetId, setDatasetId] = useState("");
  const [metrics, setMetrics] = useState({});
  const [trendData, setTrendData] = useState([]); // array of {date, value, ma3, ma7, ewma, vol7}
  const [samples, setSamples] = useState([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [runningJob, setRunningJob] = useState(null); // { jobId, status }
  const pollRef = useRef(null);

  useEffect(() => {
    (async () => {
      setLoadingPage(true);
      try {
        const latestRes = await API.getLatestDataset();
        const latest = latestRes.data;
        if (latest && latest.id) {
          const id = String(latest.id);
          setDatasetId(id);
          await loadAll(id);
        }
      } catch (e) {
        console.warn("Failed to load latest dataset", e);
      } finally {
        setLoadingPage(false);
      }
    })();

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, []);

  async function loadAll(id) {
    try {
      const [mRes, sRes, tRes] = await Promise.all([
        API.getMetrics(id).catch(() => ({ data: {} })),
        API.getSamples(id).catch(() => ({ data: [] })),
        API.getSalesTrend(id).catch(() => ({ data: { labels: [], values: [] } })),
      ]);

      setMetrics(mRes.data || {});
      setSamples(sRes.data || []);
      // normalize trend response
      const st = tRes.data || {};
      if (Array.isArray(st)) {
        // older format: simple array of {date, weekly_sales}
        setTrendData(st.map((r, i) => ({
          date: r.date || (i+1),
          value: Number(r.weekly_sales || r.value || 0)
        })));
      } else {
        // rich format expected from backend
        const labels = st.labels || [];
        const values = st.values || [];
        const ma3 = st.ma_3 || [];
        const ma7 = st.ma_7 || [];
        const ewma = st.ewma || [];
        const vol7 = st.vol_7 || [];
        const seasonal = st.seasonal || [];
        const rows = labels.map((lab, idx) => ({
          date: String(lab),
          value: Number(values[idx] || 0),
          ma3: Number(ma3[idx] || 0),
          ma7: Number(ma7[idx] || 0),
          ewma: Number(ewma[idx] || 0),
          vol7: Number(vol7[idx] || 0),
          seasonal: Number(seasonal[idx] || 0)
        }));
        setTrendData(rows);
      }
    } catch (e) {
      console.error("loadAll error", e);
    }
  }

  // run batch: support background job flow (backend returns job_id)
  const runBatch = async () => {
    if (!datasetId) {
      alert("No dataset selected");
      return;
    }
    setRunningJob({ status: "queued", jobId: null });
    try {
      const res = await API.runBatch(datasetId); // expected { job_id } with 202
      const jobId = res.data.job_id || res.data.jobId || res.data.id;
      if (!jobId) {
        // old behavior: maybe backend returned inserted count directly
        alert("Batch started (no job id returned). Refreshing data...");
        await loadAll(datasetId);
        setRunningJob(null);
        return;
      }
      setRunningJob({ status: "queued", jobId });
      // start polling
      pollRef.current = setInterval(async () => {
        try {
          const statusRes = await API.client.get(`/predict/status/${jobId}`);
          const job = statusRes.data;
          setRunningJob({ ...job, jobId });
          if (job.status === "done" || job.status === "failed") {
            clearInterval(pollRef.current);
            pollRef.current = null;
            if (job.status === "done") {
              // reload metrics & trend
              await loadAll(datasetId);
              alert(`Batch finished: inserted=${job.result?.inserted ?? "?"}`);
            } else {
              alert(`Batch failed: ${job.error || "unknown error"}`);
            }
            setRunningJob(null);
          }
        } catch (e) {
          console.warn("poll error", e);
        }
      }, 2000);
    } catch (e) {
      console.error("runBatch failed", e);
      alert("Batch request failed: " + (e.response?.data?.error || e.message));
      setRunningJob(null);
    }
  };

  // download enriched CSV (server-side enriched endpoint)
  const downloadEnriched = async () => {
    if (!datasetId) { alert("No dataset selected"); return; }
    try {
      const resp = await API.client.get(`/download/predictions_enriched/${datasetId}`, { responseType: "blob", timeout: 120000 });
      // save using browser
      const blob = resp.data;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `predictions_enriched_${datasetId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error("download failed", e);
      alert("Download failed: " + (e.response?.data?.error || e.message));
    }
  };

  return (
    <div className="content">
      <h1 style={{ marginBottom: 12 }}>Smart Supply Chain — Dashboard</h1>

      {loadingPage ? (
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <LoadingSpinner size={28} /> Loading…
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
            <KPI title="Forecast Accuracy" value={metrics?.forecast_accuracy ? `${metrics.forecast_accuracy}%` : "—"} subtitle="Model performance" />
            <KPI title="Stockout Reduction" value={metrics?.stockout_reduction ? `${metrics.stockout_reduction}%` : "—"} subtitle="Estimated" />
            <KPI title="AUC-ROC" value={metrics?.auc ?? "—"} subtitle="Quality score" />
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <h3>Sales Trend</h3>
            <div style={{ height: 360 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="date" stroke="var(--muted)" minTickGap={8} />
                  <YAxis stroke="var(--muted)" />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="value" name="Value" stroke="var(--accent)" dot={{ r: 3 }} strokeWidth={2} />
                  {/* <Line type="monotone" dataKey="ma3" name="MA-3" stroke="#60f5a2" dot={false} strokeWidth={1} />
                  <Line type="monotone" dataKey="ma7" name="MA-7" stroke="#fbbf24" dot={false} strokeWidth={1} />
                  <Line type="monotone" dataKey="ewma" name="EWMA" stroke="#a78bfa" dot={false} strokeWidth={1} /> */}
                  {/* Volatility as faint area */}
                  <Area dataKey="vol7" name="Volatility (7)" type="monotone" stroke={false} fill="rgba(96,165,250,0.06)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <h3>Run Predictions & Download</h3>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input className="input" value={datasetId} onChange={(e) => setDatasetId(e.target.value)} style={{ width: 120 }} />
              <button className="btn" onClick={runBatch} disabled={!!runningJob}>
                {runningJob ? (<><LoadingSpinner size={16} /> {runningJob.status || "Running..."}</>) : "Run Batch"}
              </button>
              <button className="btn" onClick={downloadEnriched}>Download Enriched CSV</button>
            </div>
            <div style={{ marginTop: 8, color: "var(--muted)" }}>
              Enriched CSV contains rolling averages (ma_3, ma_7), pct change & trend labels (server-side).
            </div>
          </div>

          <div className="card">
            <h3>Sample Rows (first 20)</h3>
            <div style={{ maxHeight: 260, overflow: "auto", marginTop: 8 }}>
              <table className="table">
                <thead>
                  <tr>{samples[0] && Object.keys(samples[0]).map((k) => <th key={k}>{k}</th>)}</tr>
                </thead>
                <tbody>
                  {samples.map((r, i) => (
                    <tr key={i}>
                      {Object.keys(r).map((k) => <td key={k}>{String(r[k])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

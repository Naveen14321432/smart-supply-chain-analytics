// src/pages/SchemaView.jsx
import React, { useEffect, useState } from "react";
import API from "../api";
import LoadingSpinner from "../components/LoadingSpinner";

export default function SchemaView() {
  const [datasetId, setDatasetId] = useState("");
  const [schema, setSchema] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const latest = await API.getLatestDataset();
        if (latest.data && latest.data.id) {
          const id = String(latest.data.id);
          setDatasetId(id);
          await loadSchema(id);
        } else {
          setError("No dataset uploaded yet.");
        }
      } catch (e) {
        setError("Failed to load dataset.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function loadSchema(id) {
    try {
      const res = await API.getDatasetSchema(id);
      setSchema(res.data || []);
    } catch (e) {
      console.error(e);
      setError(e.response?.data?.error || "Failed to load schema.");
    }
  }

  return (
    <div className="content">
      <h1 style={{ marginBottom: 16 }}>Dataset Schema</h1>

      {loading ? (
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <LoadingSpinner size={26} />
          Loading schema…
        </div>
      ) : error ? (
        <div style={{ color: "salmon", marginTop: 10 }}>{error}</div>
      ) : (
        <>
          <div style={{ marginBottom: 12 }}>
            <strong>Dataset ID:</strong> {datasetId}
          </div>

          <div className="card" style={{ padding: 16 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Column Name</th>
                  <th>Detected Role</th>
                </tr>
              </thead>
              <tbody>
                {schema.map((row, idx) => (
                  <tr key={idx}>
                    <td>{row.column_name}</td>
                    <td>
                      <span
                        style={{
                          color:
                            row.detected_role === "sales"
                              ? "#4ade80"
                              : row.detected_role === "inventory"
                              ? "#60a5fa"
                              : row.detected_role === "date"
                              ? "#f59e0b"
                              : "#9ca3af",
                        }}
                      >
                        {row.detected_role}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

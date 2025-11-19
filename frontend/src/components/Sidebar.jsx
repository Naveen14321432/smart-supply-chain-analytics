import React from 'react';
import { Link } from "react-router-dom";

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <h2 style={{ color:"#60a5fa", marginBottom:20 }}>Smart Supply Chain</h2>

      <nav style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Link to="/upload" className="btn">Upload Dataset</Link>
        <Link to="/" className="btn">Dashboard</Link>
        <Link to="/schema" className="btn">Schema</Link>
        <Link to="/forecast" className="btn">AI Forecast</Link>
      </nav>

      <div style={{ position: "absolute", bottom: 20, left: 20 }}>
        <small style={{ color: "#7c9ab8" }}>
          Connected: <span style={{ color:"#60a5fa" }}>Backend</span>
        </small>
      </div>
    </aside>
  );
}

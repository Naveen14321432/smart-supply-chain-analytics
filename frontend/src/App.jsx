import { BrowserRouter, Routes, Route } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import ForecastPage from "./pages/ForecastPage";
import UploadPage from "./pages/UploadPage";
import SchemaView from "./pages/SchemaView";

export default function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Sidebar />

        <div className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/forecast" element={<ForecastPage />} />
            <Route path="/schema" element={<SchemaView />} />
          </Routes>
        </div>
      </div>
    </BrowserRouter>
  );
}

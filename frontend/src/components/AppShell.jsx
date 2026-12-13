
import { useState } from "react";
import Sidebar from "./Sidebar";
import TopHeader from "./TopHeader";
import PlaceholderPage from "./PlaceholderPage";
import OverviewPage from "../features/overview/OverviewPage";
import ServicesPage from "../features/services/ServicesPage";
import DeploymentsPage from "../features/deployments/DeploymentsPage";
import IncidentsPage from "../features/incidents/IncidentsPage";
import PostmortemsPage from "../features/postmortems/PostmortemsPage";
import SettingsPage from "../features/settings/SettingsPage";

function AppShell() {
  const [activeSection, setActiveSection] = useState("Overview");

  const renderPage = () => {
    switch (activeSection) {
      case "Overview":
        return <OverviewPage />;
      case "Services":
        return <ServicesPage />;
      case "Deployments":
        return <DeploymentsPage />;
      case "Incidents":
        return <IncidentsPage />;
      case "Postmortems":
        return <PostmortemsPage />;
      case "Settings":
        return <SettingsPage />;
      default:
        return <PlaceholderPage section={activeSection} />;
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeSection={activeSection}
        onNavigate={setActiveSection}
      />
      <div className="app-main">
        <TopHeader pageTitle={activeSection} />
        <main className="page-content">{renderPage()}</main>
      </div>
    </div>
  );
}

export default AppShell;

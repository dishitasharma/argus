
import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import "./OverviewPage.css";

function SectionHeader({ title, detail }) {
  return (
    <div className="section-header">
      <div>
        <h3>{title}</h3>
        <span>{detail}</span>
      </div>
    </div>
  );
}

function StatCard({ title, value, detail, variant }) {
  return (
    <article className={`stat-card stat-card-${variant}`}>
      <div className="stat-card-topline">
        <span>{title}</span>
        <span className="stat-indicator" aria-hidden="true" />
      </div>
      <strong>{value}</strong>
      <span className="stat-detail">{detail}</span>
    </article>
  );
}

function formatDate(date) {
  if (!date) return "Date unavailable";

  return new Date(date).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function OverviewPage() {
  const [data, setData] = useState({
    services: [],
    deployments: [],
    incidents: [],
    postmortems: [],
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchDashboardData = async () => {
      setLoading(true);
      setError("");

      try {
        const [
          serviceResponse,
          deploymentResponse,
          incidentResponse,
          postmortemResponse,
        ] = await Promise.all([
          apiRequest("/services"),
          apiRequest("/deployments"),
          apiRequest("/incidents"),
          apiRequest("/postmortems"),
        ]);

        if (!cancelled) {
          setData({
            services: serviceResponse.data.services,
            deployments: deploymentResponse.data.deployments,
            incidents: incidentResponse.data.incidents,
            postmortems: postmortemResponse.data.postmortems,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load dashboard data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="overview-page">
        <p className="dashboard-message">Loading your operational overview...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="overview-page">
        <p className="dashboard-error">{error}</p>
      </div>
    );
  }

  const { services, deployments, incidents, postmortems } = data;

  const activeIncidents = incidents.filter(
    (incident) => !["resolved", "closed"].includes(incident.status)
  );

  const successfulDeployments = deployments.filter(
    (deployment) => deployment.status === "succeeded"
  ).length;

  const operationalServices = services.filter(
    (service) => service.status === "operational"
  ).length;

  const recentDeployments = [...deployments]
    .sort(
      (a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    )
    .slice(0, 5);

  const recentIncidents = [...activeIncidents]
    .sort(
      (a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    )
    .slice(0, 5);

  const serviceStatusClass = (status) => {
    if (status === "operational") return "healthy";
    if (status === "degraded") return "degraded";
    return "maintenance";
  };

  const deploymentStatusClass = (status) => {
    if (status === "succeeded") return "success";
    if (status === "in_progress") return "progress";
    if (status === "failed") return "danger";
    return "neutral";
  };

  const severityClass = (severity) => {
    if (severity === "SEV-1" || severity === "SEV-2") return "warning";
    return "info";
  };

  return (
    <div className="overview-page">
      <section className="welcome-block">
        <div>
          <h2>Operational overview</h2>
          <p>
            Here's the current pulse of your engineering systems.
          </p>
        </div>
        <span className="last-updated">
          Live application data · Updated on refresh
        </span>
      </section>

      <section className="summary-grid" aria-label="Operational summary">
        <StatCard
          title="Active Incidents"
          value={activeIncidents.length}
          detail="Requiring attention"
          variant="danger"
        />

        <StatCard
          title="Total Deployments"
          value={deployments.length}
          detail={`${successfulDeployments} successful`}
          variant="primary"
        />

        <StatCard
          title="Registered Services"
          value={services.length}
          detail={`${operationalServices} operational`}
          variant="cyan"
        />

        <StatCard
          title="Postmortems"
          value={postmortems.length}
          detail={`${postmortems.filter((item) => item.status === "published").length} published`}
          variant="success"
        />
      </section>

      <div className="dashboard-grid">
        <section className="dashboard-card deployments-card">
          <SectionHeader
            title="Recent deployments"
            detail="Latest release activity"
          />

          <div className="deployment-list">
            {recentDeployments.length === 0 ? (
              <p className="dashboard-empty">No deployments recorded yet.</p>
            ) : (
              recentDeployments.map((deployment) => {
                const service = services.find(
                  (item) => item.id === deployment.serviceId
                );

                return (
                  <div className="deployment-row" key={deployment.id}>
                    <div className="release-icon" aria-hidden="true">
                      ↗
                    </div>

                    <div className="deployment-copy">
                      <strong>{service?.name || "Unknown service"}</strong>
                      <span>
                        {deployment.version} · {deployment.environment}
                      </span>
                    </div>

                    <div className="deployment-meta">
                      <span
                        className={`status-pill ${deploymentStatusClass(deployment.status)}`}
                      >
                        {deployment.status.replace("_", " ")}
                      </span>
                      <span>{formatDate(deployment.createdAt)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="dashboard-card incidents-card">
          <SectionHeader
            title="Active incidents"
            detail="Requires attention"
          />

          <div className="incident-list">
            {recentIncidents.length === 0 ? (
              <p className="dashboard-empty">No active incidents.</p>
            ) : (
              recentIncidents.map((incident) => (
                <div className="incident-row" key={incident.id}>
                  <span
                    className={`incident-severity ${severityClass(incident.severity)}`}
                    aria-hidden="true"
                  />

                  <div className="incident-copy">
                    <strong>{incident.title}</strong>
                    <span>{incident.severity} · {incident.status}</span>
                  </div>

                  <div className="incident-meta">
                    <span className={`severity-label ${severityClass(incident.severity)}`}>
                      {incident.severity}
                    </span>
                    <span>{formatDate(incident.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="dashboard-card health-card">
          <SectionHeader
            title="Service health"
            detail="Current status across registered services"
          />

          <div className="health-list">
            {services.length === 0 ? (
              <p className="dashboard-empty">No services registered yet.</p>
            ) : (
              services.map((service) => (
                <div className="health-row" key={service.id}>
                  <span
                    className={`health-status ${serviceStatusClass(service.status)}`}
                    aria-label={service.status}
                  />
                  <strong>{service.name}</strong>
                  <span className="health-state">
                    {service.status}
                  </span>
                  <span className="health-uptime">
                    {service.criticality} criticality
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default OverviewPage;

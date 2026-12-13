
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../auth/useAuth";
import "./DeploymentsPage.css";

const ENVIRONMENTS = ["development", "staging", "production"];

const STATUS_TRANSITIONS = {
  planned: ["in_progress", "cancelled"],
  in_progress: ["succeeded", "failed", "cancelled"],
  succeeded: [],
  failed: [],
  cancelled: [],
};

const emptyForm = {
  serviceId: "",
  version: "",
  environment: "development",
  releaseNotes: "",
  commitSha: "",
};

function formatDate(value) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function DeploymentsPage() {
  const { user } = useAuth();
  const canManage = user?.role === "Admin" || user?.role === "Engineer";

  const [deployments, setDeployments] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedDeployment, setSelectedDeployment] = useState(null);
  const [relatedIncidents, setRelatedIncidents] = useState([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [deploymentResponse, serviceResponse] = await Promise.all([
        apiRequest("/deployments"),
        apiRequest("/services"),
      ]);

      setDeployments(deploymentResponse.data.deployments);
      setServices(serviceResponse.data.services);
    } catch (err) {
      setError(err.message || "Unable to load deployment data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      try {
        const [deploymentResponse, serviceResponse] = await Promise.all([
          apiRequest("/deployments"),
          apiRequest("/services"),
        ]);

        if (!cancelled) {
          setDeployments(deploymentResponse.data.deployments);
          setServices(serviceResponse.data.services);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load deployment data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      cancelled = true;
    };
  }, []);

  const serviceNames = Object.fromEntries(
    services.map((service) => [service.id, service.name])
  );

  const openCreateForm = () => {
    setForm({
      ...emptyForm,
      serviceId: services[0]?.id || "",
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      ...form,
      releaseNotes: form.releaseNotes || undefined,
      commitSha: form.commitSha || undefined,
    };

    try {
      await apiRequest("/deployments", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccess("Deployment created successfully.");
      setShowForm(false);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create deployment.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (deployment, status) => {
    setUpdatingId(deployment.id);
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/deployments/${deployment.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      setSuccess(`Deployment ${deployment.version} updated to ${status.replace("_", " ")}.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update deployment status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const viewIncidents = async (deployment) => {
    setSelectedDeployment(deployment);
    setRelatedIncidents([]);
    setIncidentsLoading(true);
    setError("");

    try {
      const response = await apiRequest(`/deployments/${deployment.id}/incidents`);
      setRelatedIncidents(response.data.incidents);
    } catch (err) {
      setError(err.message || "Unable to load related incidents.");
    } finally {
      setIncidentsLoading(false);
    }
  };

  const counts = {
    total: deployments.length,
    planned: deployments.filter((item) => item.status === "planned").length,
    inProgress: deployments.filter((item) => item.status === "in_progress").length,
    succeeded: deployments.filter((item) => item.status === "succeeded").length,
    failed: deployments.filter((item) => item.status === "failed").length,
  };

  return (
    <section className="deployments-page">
      <div className="deployments-heading">
        <div>
          <span className="deployments-eyebrow">Release activity</span>
          <h2>Deployments</h2>
          <p>Track releases across services and environments.</p>
        </div>

        {canManage && (
          <button
            className="deployment-primary-button"
            onClick={openCreateForm}
            disabled={services.length === 0}
            title={services.length === 0 ? "Register a service first" : "Create deployment"}
          >
            + New deployment
          </button>
        )}
      </div>

      <div className="deployment-summary">
        <div className="deployment-summary-card">
          <span>Total deployments</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="deployment-summary-card">
          <span>Planned</span>
          <strong>{counts.planned}</strong>
        </div>
        <div className="deployment-summary-card">
          <span>In progress</span>
          <strong>{counts.inProgress}</strong>
        </div>
        <div className="deployment-summary-card">
          <span>Succeeded</span>
          <strong>{counts.succeeded}</strong>
        </div>
        <div className="deployment-summary-card">
          <span>Failed</span>
          <strong>{counts.failed}</strong>
        </div>
      </div>

      {error && <div className="deployment-alert error" role="alert">{error}</div>}
      {success && <div className="deployment-alert success" role="status">{success}</div>}

      {showForm && (
        <form className="deployment-form" onSubmit={handleSubmit}>
          <div className="deployment-form-heading">
            <div>
              <h3>Create deployment</h3>
              <p>Record a planned release for one of your services.</p>
            </div>
            <button
              type="button"
              className="deployment-close-button"
              onClick={() => setShowForm(false)}
            >
              Close
            </button>
          </div>

          <label>
            Service *
            <select
              name="serviceId"
              value={form.serviceId}
              onChange={updateField}
              required
            >
              <option value="">Select a service</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Version *
            <input
              name="version"
              value={form.version}
              onChange={updateField}
              required
              maxLength={200}
              pattern="[A-Za-z0-9][A-Za-z0-9._+/-]{0,199}"
              placeholder="e.g. v1.4.0"
            />
          </label>

          <label>
            Environment *
            <select
              name="environment"
              value={form.environment}
              onChange={updateField}
              required
            >
              {ENVIRONMENTS.map((environment) => (
                <option key={environment} value={environment}>
                  {environment}
                </option>
              ))}
            </select>
          </label>

          <label>
            Commit SHA
            <input
              name="commitSha"
              value={form.commitSha}
              onChange={updateField}
              minLength={7}
              maxLength={64}
              pattern="[a-fA-F0-9]{7,64}"
              placeholder="e.g. a1b2c3d"
            />
          </label>

          <label className="deployment-full-width">
            Release notes
            <textarea
              name="releaseNotes"
              value={form.releaseNotes}
              onChange={updateField}
              maxLength={2000}
              rows={3}
              placeholder="Describe what's included in this release..."
            />
          </label>

          <div className="deployment-form-actions deployment-full-width">
            <button
              type="button"
              className="deployment-secondary-button"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="deployment-primary-button"
              disabled={saving}
            >
              {saving ? "Creating..." : "Create deployment"}
            </button>
          </div>
        </form>
      )}

      {selectedDeployment && (
        <div className="deployment-detail-panel">
          <div className="deployment-detail-heading">
            <div>
              <span className="deployments-eyebrow">Deployment details</span>
              <h3>{serviceNames[selectedDeployment.serviceId] || "Unknown service"} · {selectedDeployment.version}</h3>
            </div>
            <button
              className="deployment-close-button"
              onClick={() => setSelectedDeployment(null)}
            >
              Close
            </button>
          </div>

          <p className="deployment-detail-label">Related incidents</p>

          {incidentsLoading ? (
            <p>Loading related incidents...</p>
          ) : relatedIncidents.length === 0 ? (
            <p>No incidents are linked to this deployment.</p>
          ) : (
            <ul className="deployment-incident-list">
              {relatedIncidents.map((incident) => (
                <li key={incident.id}>
                  <strong>{incident.title}</strong>
                  <span>{incident.severity} · {incident.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="deployment-list-heading">
        <div>
          <h3>Deployment history</h3>
          <p>Latest deployment activity across your services.</p>
        </div>
        <button
          className="deployment-secondary-button"
          onClick={loadData}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="deployment-empty-state">Loading deployments...</div>
      ) : deployments.length === 0 ? (
        <div className="deployment-empty-state">
          <h3>No deployments recorded yet</h3>
          <p>Create a deployment to begin tracking release activity.</p>
          {canManage && services.length > 0 && (
            <button className="deployment-primary-button" onClick={openCreateForm}>
              Create your first deployment
            </button>
          )}
          {services.length === 0 && (
            <p>Register a service before creating a deployment.</p>
          )}
        </div>
      ) : (
        <div className="deployment-table-wrap">
          <table className="deployment-table">
            <thead>
              <tr>
                <th>Service / Version</th>
                <th>Environment</th>
                <th>Status</th>
                <th>Created</th>
                <th>Duration timestamps</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {deployments.map((deployment) => {
                const transitions = STATUS_TRANSITIONS[deployment.status] || [];

                return (
                  <tr key={deployment.id}>
                    <td>
                      <strong>{serviceNames[deployment.serviceId] || "Unknown service"}</strong>
                      <span className="deployment-version">{deployment.version}</span>
                      {deployment.commitSha && (
                        <code>{deployment.commitSha.slice(0, 10)}</code>
                      )}
                    </td>
                    <td>
                      <span className="deployment-environment">
                        {deployment.environment}
                      </span>
                    </td>
                    <td>
                      <span className={`deployment-status ${deployment.status}`}>
                        {deployment.status.replace("_", " ")}
                      </span>
                    </td>
                    <td>{formatDate(deployment.createdAt)}</td>
                    <td>
                      <span className="deployment-timestamp">
                        Start: {formatDate(deployment.startedAt)}
                      </span>
                      <span className="deployment-timestamp">
                        Finish: {formatDate(deployment.finishedAt)}
                      </span>
                    </td>
                    <td>
                      <div className="deployment-row-actions">
                        <button onClick={() => viewIncidents(deployment)}>
                          Incidents
                        </button>
                        {canManage && transitions.length > 0 && (
                          <select
                            aria-label={`Update ${deployment.version} status`}
                            value=""
                            disabled={updatingId === deployment.id}
                            onChange={(event) => {
                              if (event.target.value) {
                                changeStatus(deployment, event.target.value);
                              }
                            }}
                          >
                            <option value="">Update status</option>
                            {transitions.map((status) => (
                              <option key={status} value={status}>
                                {status.replace("_", " ")}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default DeploymentsPage;

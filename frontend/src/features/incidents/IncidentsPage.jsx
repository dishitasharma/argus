
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../auth/useAuth";
import "./IncidentsPage.css";

const SEVERITIES = ["SEV-1", "SEV-2", "SEV-3", "SEV-4"];

const TRANSITIONS = {
  open: ["acknowledged", "investigating"],
  acknowledged: ["investigating", "resolved"],
  investigating: ["monitoring", "resolved"],
  monitoring: ["resolved", "investigating"],
  resolved: ["closed"],
  closed: [],
};

const STATUSES = ["open", "acknowledged", "investigating", "monitoring", "resolved", "closed"];

const EVENT_LABELS = {
  incident_created: "Incident created",
  status_changed: "Status changed",
  assignment_changed: "Assignment changed",
  severity_changed: "Severity changed",
  deployment_linked: "Deployment linked",
  deployment_unlinked: "Deployment unlinked",
};

const emptyForm = {
  serviceId: "",
  title: "",
  description: "",
  severity: "SEV-3",
};

function formatDate(value) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function IncidentsPage() {
  const { user } = useAuth();
  const canManage = user?.role === "Admin" || user?.role === "Engineer";

  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const [selectedIncident, setSelectedIncident] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [linkedDeployments, setLinkedDeployments] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deploymentToLink, setDeploymentToLink] = useState("");

  const [filters, setFilters] = useState({
    serviceId: "",
    status: "",
    severity: "",
  });

  const serviceNames = useMemo(
    () => Object.fromEntries(services.map((service) => [service.id, service.name])),
    [services]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [incidentResponse, serviceResponse, deploymentResponse] = await Promise.all([
        apiRequest("/incidents"),
        apiRequest("/services"),
        apiRequest("/deployments"),
      ]);

      setIncidents(incidentResponse.data.incidents);
      setServices(serviceResponse.data.services);
      setDeployments(deploymentResponse.data.deployments);
    } catch (err) {
      setError(err.message || "Unable to load incident workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      try {
        const [incidentResponse, serviceResponse, deploymentResponse] = await Promise.all([
          apiRequest("/incidents"),
          apiRequest("/services"),
          apiRequest("/deployments"),
        ]);

        if (!cancelled) {
          setIncidents(incidentResponse.data.incidents);
          setServices(serviceResponse.data.services);
          setDeployments(deploymentResponse.data.deployments);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load incident workspace.");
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

  const filteredIncidents = incidents.filter((incident) => (
    (!filters.serviceId || incident.serviceId === filters.serviceId) &&
    (!filters.status || incident.status === filters.status) &&
    (!filters.severity || incident.severity === filters.severity)
  ));

  const counts = {
    total: incidents.length,
    active: incidents.filter((item) => !["resolved", "closed"].includes(item.status)).length,
    critical: incidents.filter((item) => item.severity === "SEV-1" && !["resolved", "closed"].includes(item.status)).length,
    resolved: incidents.filter((item) => ["resolved", "closed"].includes(item.status)).length,
  };

  const openCreateForm = () => {
    setForm({
      ...emptyForm,
      serviceId: services[0]?.id || "",
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest("/incidents", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setSuccess("Incident reported successfully.");
      setShowForm(false);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to report incident.");
    } finally {
      setSaving(false);
    }
  };

  const openIncident = async (incident) => {
    setSelectedIncident(incident);
    setDetailLoading(true);
    setTimeline([]);
    setLinkedDeployments([]);
    setDeploymentToLink("");
    setError("");

    try {
      const [timelineResponse, deploymentResponse] = await Promise.all([
        apiRequest(`/incidents/${incident.id}/timeline`),
        apiRequest(`/incidents/${incident.id}/deployments`),
      ]);

      setTimeline(timelineResponse.data.events);
      setLinkedDeployments(deploymentResponse.data.deployments);
    } catch (err) {
      setError(err.message || "Unable to load incident details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelectedIncident = async () => {
    if (!selectedIncident) return;

    const response = await apiRequest(`/incidents/${selectedIncident.id}`);
    const updated = response.data.incident;

    setSelectedIncident(updated);
    setIncidents((current) => current.map((item) => (
      item.id === updated.id ? updated : item
    )));

    const [timelineResponse, deploymentResponse] = await Promise.all([
      apiRequest(`/incidents/${updated.id}/timeline`),
      apiRequest(`/incidents/${updated.id}/deployments`),
    ]);

    setTimeline(timelineResponse.data.events);
    setLinkedDeployments(deploymentResponse.data.deployments);
  };

  const changeStatus = async (incident, status) => {
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/incidents/${incident.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      setSuccess(`Incident status changed to ${status}.`);
      await loadData();

      if (selectedIncident?.id === incident.id) {
        await refreshSelectedIncident();
      }
    } catch (err) {
      setError(err.message || "Unable to update incident status.");
    }
  };

  const updateSeverity = async (incident, severity) => {
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/incidents/${incident.id}`, {
        method: "PATCH",
        body: JSON.stringify({ severity }),
      });

      setSuccess("Incident severity updated.");
      await loadData();

      if (selectedIncident?.id === incident.id) {
        await refreshSelectedIncident();
      }
    } catch (err) {
      setError(err.message || "Unable to update severity.");
    }
  };

  const assignToSelf = async (incident) => {
    setError("");
    setSuccess("");

    const assignedTo = incident.assignedTo === user.id ? null : user.id;

    try {
      await apiRequest(`/incidents/${incident.id}/assignment`, {
        method: "PATCH",
        body: JSON.stringify({ assignedTo }),
      });

      setSuccess(assignedTo ? "Incident assigned to you." : "Your assignment was removed.");
      await loadData();

      if (selectedIncident?.id === incident.id) {
        await refreshSelectedIncident();
      }
    } catch (err) {
      setError(err.message || "Unable to update assignment.");
    }
  };

  const linkDeployment = async () => {
    if (!selectedIncident || !deploymentToLink) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(`/incidents/${selectedIncident.id}/deployments`, {
        method: "POST",
        body: JSON.stringify({ deploymentId: deploymentToLink }),
      });

      setSuccess("Deployment linked to incident.");
      setDeploymentToLink("");
      await refreshSelectedIncident();
    } catch (err) {
      setError(err.message || "Unable to link deployment.");
    }
  };

  const unlinkDeployment = async (deploymentId) => {
    if (!selectedIncident) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/incidents/${selectedIncident.id}/deployments/${deploymentId}`,
        { method: "DELETE" }
      );

      setSuccess("Deployment unlinked.");
      await refreshSelectedIncident();
    } catch (err) {
      setError(err.message || "Unable to unlink deployment.");
    }
  };

  const availableDeployments = deployments.filter((deployment) => (
    deployment.serviceId === selectedIncident?.serviceId &&
    !linkedDeployments.some((linked) => linked.id === deployment.id)
  ));

  const filteredDeploymentOptions = deployments.filter(
    (deployment) => deployment.serviceId === form.serviceId
  );

  return (
    <section className="incidents-page">
      <div className="incidents-heading">
        <div>
          <span className="incidents-eyebrow">Response center</span>
          <h2>Incidents</h2>
          <p>Coordinate response, track impact and preserve operational history.</p>
        </div>

        {canManage && (
          <button
            className="incident-primary-button"
            onClick={openCreateForm}
            disabled={services.length === 0}
            title={services.length === 0 ? "Register a service first" : "Report incident"}
          >
            + Report incident
          </button>
        )}
      </div>

      <div className="incident-summary">
        <div className="incident-summary-card">
          <span>Total incidents</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="incident-summary-card">
          <span>Active</span>
          <strong>{counts.active}</strong>
        </div>
        <div className="incident-summary-card">
          <span>Active SEV-1</span>
          <strong>{counts.critical}</strong>
        </div>
        <div className="incident-summary-card">
          <span>Resolved / Closed</span>
          <strong>{counts.resolved}</strong>
        </div>
      </div>

      {error && <div className="incident-alert error" role="alert">{error}</div>}
      {success && <div className="incident-alert success" role="status">{success}</div>}

      {showForm && (
        <form className="incident-form" onSubmit={handleCreate}>
          <div className="incident-form-heading">
            <div>
              <h3>Report an incident</h3>
              <p>Record an operational issue affecting a service.</p>
            </div>
            <button type="button" className="incident-close-button" onClick={() => setShowForm(false)}>
              Close
            </button>
          </div>

          <label>
            Service *
            <select name="serviceId" value={form.serviceId} onChange={updateForm} required>
              <option value="">Select service</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.name}</option>
              ))}
            </select>
          </label>

          <label>
            Severity *
            <select name="severity" value={form.severity} onChange={updateForm} required>
              {SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>{severity}</option>
              ))}
            </select>
          </label>

          <label className="incident-full-width">
            Incident title *
            <input
              name="title"
              value={form.title}
              onChange={updateForm}
              minLength={3}
              maxLength={200}
              required
              placeholder="e.g. API requests returning 500 errors"
            />
          </label>

          <label className="incident-full-width">
            Description *
            <textarea
              name="description"
              value={form.description}
              onChange={updateForm}
              maxLength={5000}
              rows={4}
              required
              placeholder="Describe the symptoms and known impact..."
            />
          </label>

          {filteredDeploymentOptions.length > 0 && (
            <div className="incident-full-width">
              <p className="incident-field-label">Related deployments (optional)</p>
              <p className="incident-form-hint">
                You can also link deployments after creating the incident.
              </p>
            </div>
          )}

          <div className="incident-form-actions incident-full-width">
            <button type="button" className="incident-secondary-button" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="incident-primary-button" disabled={saving}>
              {saving ? "Reporting..." : "Report incident"}
            </button>
          </div>
        </form>
      )}

      {selectedIncident && (
        <div className="incident-detail-panel">
          <div className="incident-detail-heading">
            <div>
              <span className="incidents-eyebrow">Incident details</span>
              <h3>{selectedIncident.title}</h3>
              <p>
                {serviceNames[selectedIncident.serviceId] || "Unknown service"} ·
                {" "}{selectedIncident.severity} · {selectedIncident.status}
              </p>
            </div>
            <button
              className="incident-close-button"
              onClick={() => setSelectedIncident(null)}
            >
              Close details
            </button>
          </div>

          <div className="incident-detail-description">
            <span>Description</span>
            <p>{selectedIncident.description}</p>
          </div>

          <div className="incident-detail-controls">
            <div>
              <label htmlFor="incident-severity">Severity</label>
              <select
                id="incident-severity"
                value={selectedIncident.severity}
                disabled={!canManage || selectedIncident.status === "closed"}
                onChange={(event) => updateSeverity(selectedIncident, event.target.value)}
              >
                {SEVERITIES.map((severity) => (
                  <option key={severity} value={severity}>{severity}</option>
                ))}
              </select>
            </div>

            {user?.role === "Engineer" && (
                <div className="incident-assignment-control">
                    {selectedIncident.assignedTo === user.id && (
                    <span className="incident-assignee-name">
                        Assigned to: {user.name}
                    </span>
                    )}

                    <button
                    className="incident-secondary-button"
                    onClick={() => assignToSelf(selectedIncident)}
                    >
                    {selectedIncident.assignedTo === user.id ? "Unassign me" : "Assign to me"}
                    </button>
                </div>
            )}

            {canManage && TRANSITIONS[selectedIncident.status]?.length > 0 && (
              <div>
                <label htmlFor="incident-status">Update status</label>
                <select
                  id="incident-status"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) {
                      changeStatus(selectedIncident, event.target.value);
                    }
                  }}
                >
                  <option value="">Choose transition</option>
                  {TRANSITIONS[selectedIncident.status].map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="incident-detail-section">
            <h4>Deployment correlation</h4>
            {availableDeployments.length > 0 && canManage && (
              <div className="incident-link-controls">
                <select
                  value={deploymentToLink}
                  onChange={(event) => setDeploymentToLink(event.target.value)}
                >
                  <option value="">Select a deployment</option>
                  {availableDeployments.map((deployment) => (
                    <option key={deployment.id} value={deployment.id}>
                      {deployment.version} · {deployment.environment}
                    </option>
                  ))}
                </select>
                <button
                  className="incident-secondary-button"
                  onClick={linkDeployment}
                  disabled={!deploymentToLink}
                >
                  Link deployment
                </button>
              </div>
            )}

            {linkedDeployments.length === 0 ? (
              <p className="incident-muted">No deployments linked to this incident.</p>
            ) : (
              <ul className="incident-linked-list">
                {linkedDeployments.map((deployment) => (
                  <li key={deployment.id}>
                    <span>
                      <strong>{deployment.version}</strong>
                      <small>{deployment.environment} · {deployment.status}</small>
                    </span>
                    {canManage && (
                      <button onClick={() => unlinkDeployment(deployment.id)}>
                        Unlink
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="incident-detail-section">
            <h4>Incident timeline</h4>
            {detailLoading ? (
              <p className="incident-muted">Loading incident history...</p>
            ) : timeline.length === 0 ? (
              <p className="incident-muted">No timeline events available.</p>
            ) : (
              <ol className="incident-timeline">
                {timeline.map((event) => (
                  <li key={event.id}>
                    <span className="incident-timeline-dot" />
                    <div>
                      <strong>{EVENT_LABELS[event.eventType] || event.eventType}</strong>
                      {event.previousValue && (
                        <span>{String(event.previousValue)} → {String(event.newValue)}</span>
                      )}
                      {event.newValue && !event.previousValue && typeof event.newValue === "object" && (
                        <span>{Object.entries(event.newValue).map(([key, value]) => `${key}: ${value}`).join(" · ")}</span>
                      )}
                      <time>{formatDate(event.createdAt)}</time>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      <div className="incident-list-heading">
        <div>
          <h3>Incident register</h3>
          <p>Latest incidents across your services.</p>
        </div>
        <button className="incident-secondary-button" onClick={loadData} disabled={loading}>
          Refresh
        </button>
      </div>

      <div className="incident-filters">
        <select
          aria-label="Filter by service"
          value={filters.serviceId}
          onChange={(event) => setFilters((current) => ({ ...current, serviceId: event.target.value }))}
        >
          <option value="">All services</option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>{service.name}</option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          value={filters.severity}
          onChange={(event) => setFilters((current) => ({ ...current, severity: event.target.value }))}
        >
          <option value="">All severities</option>
          {SEVERITIES.map((severity) => (
            <option key={severity} value={severity}>{severity}</option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
        >
          <option value="">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="incident-empty-state">Loading incidents...</div>
      ) : filteredIncidents.length === 0 ? (
        <div className="incident-empty-state">
          <h3>No incidents found</h3>
          <p>Reported incidents will appear here.</p>
          {canManage && services.length > 0 && (
            <button className="incident-primary-button" onClick={openCreateForm}>
              Report your first incident
            </button>
          )}
        </div>
      ) : (
        <div className="incident-table-wrap">
          <table className="incident-table">
            <thead>
              <tr>
                <th>Incident</th>
                <th>Service</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Reported</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIncidents.map((incident) => (
                <tr key={incident.id}>
                  <td>
                    <strong>{incident.title}</strong>
                    <span>{incident.id.slice(-8)}</span>
                  </td>
                  <td>{serviceNames[incident.serviceId] || "Unknown service"}</td>
                  <td>
                    <span className={`incident-severity ${incident.severity.toLowerCase()}`}>
                      {incident.severity}
                    </span>
                  </td>
                  <td>
                    <span className={`incident-status ${incident.status}`}>
                      {incident.status}
                    </span>
                  </td>
                  <td>{formatDate(incident.createdAt)}</td>
                  <td>
                    <button className="incident-view-button" onClick={() => openIncident(incident)}>
                      View details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default IncidentsPage;

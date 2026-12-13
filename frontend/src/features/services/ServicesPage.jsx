
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../auth/useAuth";
import "./ServicesPage.css";

const ENVIRONMENTS = ["development", "staging", "production"];
const CRITICALITIES = ["low", "medium", "high", "critical"];
const STATUSES = ["operational", "degraded", "maintenance"];

const emptyForm = {
  name: "",
  description: "",
  environments: [],
  criticality: "medium",
  repositoryUrl: "",
};

function ServicesPage() {
  const { user } = useAuth();
  const canManage = user?.role === "Admin" || user?.role === "Engineer";

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/services");
      setServices(response.data.services);
    } catch (err) {
      setError(err.message || "Unable to load services.");
    } finally {
      setLoading(false);
    }
  }, []);

 useEffect(() => {
  let cancelled = false;

  async function fetchServices() {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/services");

      if (!cancelled) {
        setServices(response.data.services);
      }
    } catch (err) {
      if (!cancelled) {
        setError(err.message || "Unable to load services.");
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  fetchServices();

  return () => {
    cancelled = true;
  };
}, []);

  const openCreateForm = () => {
    setEditingService(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openEditForm = (service) => {
    setEditingService(service);
    setForm({
      name: service.name || "",
      description: service.description || "",
      environments: service.environments || [],
      criticality: service.criticality || "medium",
      repositoryUrl: service.repositoryUrl || "",
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const toggleEnvironment = (environment) => {
    setForm((current) => ({
      ...current,
      environments: current.environments.includes(environment)
        ? current.environments.filter((item) => item !== environment)
        : [...current.environments, environment],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      ...form,
      description: form.description || undefined,
      repositoryUrl: form.repositoryUrl || undefined,
    };

    try {
      if (editingService) {
        await apiRequest(`/services/${editingService.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccess("Service updated successfully.");
      } else {
        await apiRequest("/services", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccess("Service registered successfully.");
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingService(null);
      await loadServices();
    } catch (err) {
      setError(err.message || "Unable to save service.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (service, status) => {
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/services/${service.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setSuccess(`${service.name} status updated.`);
      await loadServices();
    } catch (err) {
      setError(err.message || "Unable to update service status.");
    }
  };

  const archiveService = async (service) => {
    const confirmed = window.confirm(
      `Archive "${service.name}"? It will no longer appear in the active service registry.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(`/services/${service.id}/archive`, {
        method: "PATCH",
      });
      setSuccess(`${service.name} has been archived.`);
      await loadServices();
    } catch (err) {
      setError(err.message || "Unable to archive service.");
    }
  };

  return (
    <section className="services-page">
      <div className="services-heading">
        <div>
          <span className="services-eyebrow">Service registry</span>
          <h2>Services</h2>
          <p>Manage your applications and their operational health.</p>
        </div>

        {canManage && (
          <button className="service-primary-button" onClick={openCreateForm}>
            + Register service
          </button>
        )}
      </div>

      <div className="services-summary">
        <div className="service-summary-card">
          <span>Total services</span>
          <strong>{services.length}</strong>
        </div>
        <div className="service-summary-card">
          <span>Operational</span>
          <strong>{services.filter((item) => item.status === "operational").length}</strong>
        </div>
        <div className="service-summary-card">
          <span>Degraded</span>
          <strong>{services.filter((item) => item.status === "degraded").length}</strong>
        </div>
        <div className="service-summary-card">
          <span>Maintenance</span>
          <strong>{services.filter((item) => item.status === "maintenance").length}</strong>
        </div>
      </div>

      {error && <div className="service-alert error" role="alert">{error}</div>}
      {success && <div className="service-alert success" role="status">{success}</div>}

      {showForm && (
        <form className="service-form" onSubmit={handleSubmit}>
          <div className="service-form-heading">
            <div>
              <h3>{editingService ? "Edit service" : "Register a service"}</h3>
              <p>Enter the details for this application.</p>
            </div>
            <button type="button" className="service-close-button" onClick={() => setShowForm(false)}>
              Close
            </button>
          </div>

          <label>
            Service name *
            <input
              name="name"
              value={form.name}
              onChange={updateField}
              minLength={2}
              maxLength={120}
              required
              placeholder="e.g. Payments API"
            />
          </label>

          <label>
            Description
            <textarea
              name="description"
              value={form.description}
              onChange={updateField}
              maxLength={1000}
              rows={3}
              placeholder="What does this service do?"
            />
          </label>

          <fieldset>
            <legend>Environments</legend>
            <div className="service-checkboxes">
              {ENVIRONMENTS.map((environment) => (
                <label key={environment}>
                  <input
                    type="checkbox"
                    checked={form.environments.includes(environment)}
                    onChange={() => toggleEnvironment(environment)}
                  />
                  {environment}
                </label>
              ))}
            </div>
          </fieldset>

          <label>
            Criticality
            <select name="criticality" value={form.criticality} onChange={updateField}>
              {CRITICALITIES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>

          <label>
            Repository URL
            <input
              name="repositoryUrl"
              type="url"
              value={form.repositoryUrl}
              onChange={updateField}
              placeholder="https://github.com/organisation/repository"
            />
          </label>

          <div className="service-form-actions">
            <button type="button" className="service-secondary-button" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="service-primary-button" disabled={saving}>
              {saving ? "Saving..." : editingService ? "Save changes" : "Create service"}
            </button>
          </div>
        </form>
      )}

      <div className="services-list-heading">
        <div>
          <h3>Registered services</h3>
          <p>Your active service inventory</p>
        </div>
        <button className="service-secondary-button" onClick={loadServices} disabled={loading}>
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="services-empty-state">Loading services...</div>
      ) : services.length === 0 ? (
        <div className="services-empty-state">
          <h3>No services registered yet</h3>
          <p>Register your first service to start tracking its operational health.</p>
          {canManage && (
            <button className="service-primary-button" onClick={openCreateForm}>
              Register your first service
            </button>
          )}
        </div>
      ) : (
        <div className="services-table-wrap">
          <table className="services-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Criticality</th>
                <th>Environments</th>
                <th>Status</th>
                {canManage && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {services.map((service) => (
                <tr key={service.id}>
                  <td>
                    <strong>{service.name}</strong>
                    <span className="service-description">
                      {service.description || "No description provided"}
                    </span>
                    {service.repositoryUrl && (
                      <a href={service.repositoryUrl} target="_blank" rel="noreferrer">
                        Repository ↗
                      </a>
                    )}
                  </td>
                  <td>
                    <span className={`criticality-tag ${service.criticality}`}>
                      {service.criticality}
                    </span>
                  </td>
                  <td>
                    <div className="environment-tags">
                      {service.environments?.length
                        ? service.environments.map((environment) => (
                            <span key={environment}>{environment}</span>
                          ))
                        : "—"}
                    </div>
                  </td>
                  <td>
                    <span className={`service-status ${service.status}`}>
                      {service.status}
                    </span>
                  </td>
                  {canManage && (
                    <td>
                      <div className="service-row-actions">
                        <button onClick={() => openEditForm(service)}>Edit</button>
                        <select
                          aria-label={`Change status for ${service.name}`}
                          value={service.status}
                          onChange={(event) => changeStatus(service, event.target.value)}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                        <button className="archive-action" onClick={() => archiveService(service)}>
                          Archive
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default ServicesPage;

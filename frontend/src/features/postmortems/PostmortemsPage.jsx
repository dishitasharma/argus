
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../auth/useAuth";
import "./PostmortemsPage.css";

const POSTMORTEM_STATUSES = ["draft", "in_review", "published"];

const emptyPostmortemForm = {
  title: "",
  summary: "",
  impact: "",
  rootCause: "",
  contributingFactors: "",
  resolution: "",
  lessonsLearned: "",
};

function formatDate(value) {
  if (!value) return "â€”";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function PostmortemsPage() {
  const { user } = useAuth();
  const canManage = user?.role === "Admin" || user?.role === "Engineer";
  const isAdmin = user?.role === "Admin";
  const [postmortems, setPostmortems] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [selectedPostmortem, setSelectedPostmortem] = useState(null);
  const [actions, setActions] = useState([]);
  const [showActionForm, setShowActionForm] = useState(false);
  const [editingActionId, setEditingActionId] = useState(null);
  const [actionSaving, setActionSaving] = useState(false);

  const emptyActionForm = {
    title: "",
    description: "",
    priority: "medium",
    dueDate: "",
  };

  const [actionForm, setActionForm] = useState(emptyActionForm);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editingPostmortem, setEditingPostmortem] = useState(false);
  const [detailForm, setDetailForm] = useState(emptyPostmortemForm);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [statusFilter, setStatusFilter] = useState("all");
  const [postmortemForm, setPostmortemForm] = useState(
    emptyPostmortemForm
  );
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setError("");

    try {
      const [postmortemResponse, incidentResponse, serviceResponse] =
        await Promise.all([
          apiRequest("/postmortems"),
          apiRequest("/incidents"),
          apiRequest("/services"),
        ]);

      setPostmortems(postmortemResponse.data.postmortems);
      setIncidents(incidentResponse.data.incidents);
      setServices(serviceResponse.data.services);
    } catch (err) {
      setError(err.message || "Unable to load postmortems.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setLoading(true);

      try {
        const [postmortemResponse, incidentResponse, serviceResponse] =
          await Promise.all([
            apiRequest("/postmortems"),
            apiRequest("/incidents"),
            apiRequest("/services"),
          ]);

        if (!cancelled) {
          setPostmortems(postmortemResponse.data.postmortems);
          setIncidents(incidentResponse.data.incidents);
          setServices(serviceResponse.data.services);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load postmortems.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, []);

  const serviceName = (serviceId) =>
    services.find((service) => service.id === serviceId)?.name ||
    "Unknown service";

  const incidentTitle = (incidentId) =>
    incidents.find((incident) => incident.id === incidentId)?.title ||
    "Unknown incident";

  const eligibleIncidents = incidents.filter(
    (incident) =>
      ["resolved", "closed"].includes(incident.status) &&
      !postmortems.some(
        (postmortem) => postmortem.incidentId === incident.id
      )
  );

  const filteredPostmortems =
    statusFilter === "all"
      ? postmortems
      : postmortems.filter(
          (postmortem) => postmortem.status === statusFilter
        );


  const updatePostmortemField = (event) => {
    const { name, value } = event.target;

    setPostmortemForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleCreatePostmortem = async (event) => {
    event.preventDefault();

    if (!selectedPostmortem?.incidentId) {
      setError("Please select an incident first.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      incidentId: selectedPostmortem.incidentId,
      ...postmortemForm,
      contributingFactors: postmortemForm.contributingFactors || undefined,
      lessonsLearned: postmortemForm.lessonsLearned || undefined,
    };

    try {
      await apiRequest("/postmortems", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccess("Postmortem created successfully.");
      setSelectedPostmortem(null);
      setPostmortemForm(emptyPostmortemForm);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create postmortem.");
    } finally {
      setSaving(false);
    }
  };



  const openPostmortem = async (postmortem) => {
    setError("");
    setSuccess("");
    setDetailLoading(true);
    setEditingPostmortem(false);
    setSelectedPostmortem(postmortem);

    try {
      const [postmortemResponse, actionsResponse] = await Promise.all([
        apiRequest(`/postmortems/${postmortem.id}`),
        apiRequest(`/postmortems/${postmortem.id}/actions`),
      ]);

      setSelectedPostmortem(postmortemResponse.data.postmortem);
      setDetailForm({
        title: postmortemResponse.data.postmortem.title || "",
        summary: postmortemResponse.data.postmortem.summary || "",
        impact: postmortemResponse.data.postmortem.impact || "",
        rootCause: postmortemResponse.data.postmortem.rootCause || "",
        contributingFactors:
          postmortemResponse.data.postmortem.contributingFactors || "",
        resolution: postmortemResponse.data.postmortem.resolution || "",
        lessonsLearned:
          postmortemResponse.data.postmortem.lessonsLearned || "",
      });

      setActions(actionsResponse.data.actions);
    } catch (err) {
      setActions([]);
      setError(err.message || "Unable to load postmortem details.");
    } finally {
      setDetailLoading(false);
    }
  };


  const updateDetailField = (event) => {
    const { name, value } = event.target;

    setDetailForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const savePostmortem = async (event) => {
    event.preventDefault();

    if (!selectedPostmortem) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...detailForm,
        contributingFactors: detailForm.contributingFactors || undefined,
        lessonsLearned: detailForm.lessonsLearned || undefined,
      };

      const response = await apiRequest(
        `/postmortems/${selectedPostmortem.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      setSelectedPostmortem(response.data.postmortem);
      setEditingPostmortem(false);
      setSuccess("Postmortem updated successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update postmortem.");
    } finally {
      setSaving(false);
    }
  };

  const changePostmortemStatus = async (status) => {
    if (!selectedPostmortem) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiRequest(
        `/postmortems/${selectedPostmortem.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );

      setSelectedPostmortem(response.data.postmortem);
      setSuccess(`Postmortem moved to ${status.replace("_", " ")}.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update postmortem status.");
    } finally {
      setSaving(false);
    }
  };

  const loadActions = async (postmortemId) => {
    const response = await apiRequest(
        `/postmortems/${postmortemId}/actions`
    );
    setActions(response.data.actions);
  };

  const updateActionField = (event) => {
    const { name, value } = event.target;

    setActionForm((current) => ({
        ...current,
        [name]: value,
    }));
  };

  const resetActionForm = () => {
    setActionForm(emptyActionForm);
    setEditingActionId(null);
    setShowActionForm(false);
  };

  const handleCreateAction = async (event) => {
    event.preventDefault();
    if (!selectedPostmortem) return;

    setActionSaving(true);
    setError("");
    setSuccess("");

    try {
        const payload = {
        ...actionForm,
        dueDate: actionForm.dueDate
            ? new Date(actionForm.dueDate).toISOString()
            : null,
        };

        await apiRequest(
        `/postmortems/${selectedPostmortem.id}/actions`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        }
        );

        await loadActions(selectedPostmortem.id);
        resetActionForm();
        setSuccess("Corrective action created successfully.");
    } catch (err) {
        setError(err.message || "Unable to create corrective action.");
    } finally {
        setActionSaving(false);
    }
  };

  const startEditingAction = (action) => {
    setEditingActionId(action.id);
    setActionForm({
        title: action.title,
        description: action.description,
        priority: action.priority,
        dueDate: action.dueDate
        ? new Date(action.dueDate).toISOString().slice(0, 10)
        : "",
    });
    setShowActionForm(true);
  };

  const handleUpdateAction = async (event) => {
    event.preventDefault();
    if (!editingActionId) return;

    setActionSaving(true);
    setError("");
    setSuccess("");

    try {
        const payload = {
        ...actionForm,
        dueDate: actionForm.dueDate
            ? new Date(actionForm.dueDate).toISOString()
            : null,
        };

        await apiRequest(`/corrective-actions/${editingActionId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
        });

        await loadActions(selectedPostmortem.id);
        resetActionForm();
        setSuccess("Corrective action updated successfully.");
    } catch (err) {
        setError(err.message || "Unable to update corrective action.");
    } finally {
        setActionSaving(false);
    }
  };

  const handleActionAssignment = async (action) => {
    setActionSaving(true);
    setError("");
    setSuccess("");

    try {
        await apiRequest(`/corrective-actions/${action.id}/assignment`, {
        method: "PATCH",
        body: JSON.stringify({
            assignedTo: action.assignedTo ? null : user.id,
        }),
        });

        await loadActions(selectedPostmortem.id);

        setSuccess(
        action.assignedTo
            ? "Corrective action unassigned."
            : "Corrective action assigned to you."
        );
    } catch (err) {
        setError(err.message || "Unable to update assignment.");
    } finally {
        setActionSaving(false);
    }
  };

  const handleActionStatus = async (action, status) => {
    setActionSaving(true);
    setError("");
    setSuccess("");

    try {
        await apiRequest(`/corrective-actions/${action.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
        });

        await loadActions(selectedPostmortem.id);
        setSuccess(`Corrective action moved to ${status.replace("_", " ")}.`);
    } catch (err) {
        setError(err.message || "Unable to update action status.");
    } finally {
        setActionSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="postmortems-page">
        <div className="postmortems-loading">Loading postmortems...</div>
      </div>
    );
  }

  return (
    <div className="postmortems-page">
      <div className="postmortems-heading">
        <div>
          <span className="page-eyebrow">RELIABILITY MANAGEMENT</span>
          <h1>Postmortems</h1>
          <p>
            Understand incidents, document root causes, and track corrective
            actions.
          </p>
        </div>

        <button
          className="postmortems-refresh"
          onClick={loadData}
          type="button"
        >
          Refresh
        </button>
      </div>

      {error && <div className="postmortems-alert error">{error}</div>}
      {success && <div className="postmortems-alert success">{success}</div>}

      <div className="postmortems-stats">
        <div className="postmortem-stat">
          <span>Total postmortems</span>
          <strong>{postmortems.length}</strong>
        </div>

        <div className="postmortem-stat">
          <span>Drafts</span>
          <strong>
            {postmortems.filter((item) => item.status === "draft").length}
          </strong>
        </div>

        <div className="postmortem-stat">
          <span>In review</span>
          <strong>
            {postmortems.filter((item) => item.status === "in_review").length}
          </strong>
        </div>

        <div className="postmortem-stat">
          <span>Published</span>
          <strong>
            {postmortems.filter((item) => item.status === "published").length}
          </strong>
        </div>
      </div>

      <section className="postmortems-section">
        <div className="postmortems-section-heading">
          <div>
            <h2>Incident postmortems</h2>
            <p>Document the causes and lessons behind resolved incidents.</p>
          </div>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {POSTMORTEM_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replace("_", " ")}
              </option>
            ))}
          </select>
        </div>

        {filteredPostmortems.length === 0 ? (
          <div className="postmortems-empty">
            <h3>No postmortems found</h3>
            <p>
              Create a postmortem from a resolved or closed incident to begin
              documenting what happened.
            </p>
          </div>
        ) : (
          <div className="postmortems-list">
            {filteredPostmortems.map((postmortem) => (
              <button
                className="postmortem-card"
                key={postmortem.id}
                type="button"
                onClick={() => openPostmortem(postmortem)}
              >
                <div className="postmortem-card-main">
                  <span className={`postmortem-status ${postmortem.status}`}>
                    {postmortem.status.replace("_", " ")}
                  </span>

                  <h3>{postmortem.title}</h3>

                  <p>
                    {incidentTitle(postmortem.incidentId)} Â·{" "}
                    {serviceName(postmortem.serviceId)}
                  </p>
                </div>

                <span className="postmortem-card-date">
                  {formatDate(postmortem.createdAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="postmortems-section">
        <div className="postmortems-section-heading">
          <div>
            <h2>Ready for analysis</h2>
            <p>
              Resolved and closed incidents that do not have a postmortem yet.
            </p>
          </div>
        </div>

        {eligibleIncidents.length === 0 ? (
          <div className="postmortems-empty">
            <h3>You're all caught up</h3>
            <p>
              There are no eligible incidents waiting for postmortem analysis.
            </p>
          </div>
        ) : (
          <div className="postmortems-list">
            {eligibleIncidents.map((incident) => (
              <div className="postmortem-card" key={incident.id}>
                <div className="postmortem-card-main">
                  <span className="postmortem-status eligible">
                    {incident.status}
                  </span>

                  <h3>{incident.title}</h3>

                  <p>
                    {serviceName(incident.serviceId)} Â· {incident.severity}
                  </p>
                </div>

                <button
                  className="postmortem-create-button"
                  type="button"
                  onClick={() =>
                    setSelectedPostmortem({
                      mode: "create",
                      incidentId: incident.id,
                    })
                  }
                >
                  Create postmortem
                </button>
              </div>
            ))}
          </div>
        )}
      </section>


      {selectedPostmortem?.mode === "create" && (
        <section className="postmortem-form-panel">
          <div className="postmortem-form-heading">
            <div>
              <span className="page-eyebrow">INCIDENT ANALYSIS</span>
              <h2>Create postmortem</h2>
              <p>
                Document what happened, its impact, and what your team
                learned.
              </p>
            </div>

            <button
              type="button"
              className="postmortems-refresh"
              onClick={() => {
                setSelectedPostmortem(null);
                setPostmortemForm(emptyPostmortemForm);
              }}
            >
              Cancel
            </button>
          </div>

          <form
            className="postmortem-form"
            onSubmit={handleCreatePostmortem}
          >
            <label>
              Incident
              <input
                value={incidentTitle(selectedPostmortem.incidentId)}
                disabled
              />
            </label>

            <label>
              Postmortem title *
              <input
                name="title"
                value={postmortemForm.title}
                onChange={updatePostmortemField}
                minLength={3}
                maxLength={200}
                required
                placeholder="e.g. Payment API production outage"
              />
            </label>

            <label>
              Summary *
              <textarea
                name="summary"
                value={postmortemForm.summary}
                onChange={updatePostmortemField}
                maxLength={3000}
                rows={3}
                required
                placeholder="Provide a concise overview of the incident."
              />
            </label>

            <label>
              Impact *
              <textarea
                name="impact"
                value={postmortemForm.impact}
                onChange={updatePostmortemField}
                maxLength={3000}
                rows={3}
                required
                placeholder="Describe affected services, users, and business impact."
              />
            </label>

            <label>
              Root cause *
              <textarea
                name="rootCause"
                value={postmortemForm.rootCause}
                onChange={updatePostmortemField}
                maxLength={5000}
                rows={4}
                required
                placeholder="Explain the underlying technical cause."
              />
            </label>

            <label>
              Contributing factors
              <textarea
                name="contributingFactors"
                value={postmortemForm.contributingFactors}
                onChange={updatePostmortemField}
                maxLength={3000}
                rows={3}
                placeholder="What additional factors contributed to the incident?"
              />
            </label>

            <label>
              Resolution *
              <textarea
                name="resolution"
                value={postmortemForm.resolution}
                onChange={updatePostmortemField}
                maxLength={3000}
                rows={3}
                required
                placeholder="How was the incident resolved?"
              />
            </label>

            <label>
              Lessons learned
              <textarea
                name="lessonsLearned"
                value={postmortemForm.lessonsLearned}
                onChange={updatePostmortemField}
                maxLength={3000}
                rows={3}
                placeholder="What should be improved to prevent recurrence?"
              />
            </label>

            <div className="postmortem-form-actions">
              <button
                type="button"
                className="postmortems-refresh"
                onClick={() => {
                  setSelectedPostmortem(null);
                  setPostmortemForm(emptyPostmortemForm);
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="postmortem-create-button"
                disabled={saving}
              >
                {saving ? "Creating..." : "Create postmortem"}
              </button>
            </div>
          </form>
        </section>
      )}


      {selectedPostmortem && selectedPostmortem.mode !== "create" && (
        <section className="postmortem-detail-panel">
          {detailLoading ? (
            <div className="postmortems-loading">
              Loading postmortem details...
            </div>
          ) : (
            <>
              <div className="postmortem-detail-heading">
                <div>
                  <span className="page-eyebrow">INCIDENT ANALYSIS</span>
                  <h2>{selectedPostmortem.title}</h2>
                  <p>
                    {incidentTitle(selectedPostmortem.incidentId)} Â·{" "}
                    {serviceName(selectedPostmortem.serviceId)}
                  </p>
                  <span
                    className={`postmortem-status ${selectedPostmortem.status}`}
                  >
                    {selectedPostmortem.status.replace("_", " ")}
                  </span>
                </div>

                <button
                  type="button"
                  className="postmortems-refresh"
                  onClick={() => {
                    setSelectedPostmortem(null);
                    setActions([]);
                    setEditingPostmortem(false);
                  }}
                >
                  Close
                </button>
              </div>

              <div className="postmortem-detail-actions">
                {canManage &&
                  selectedPostmortem.status !== "published" &&
                  !editingPostmortem && (
                    <button
                      type="button"
                      className="postmortems-refresh"
                      onClick={() => setEditingPostmortem(true)}
                    >
                      Edit analysis
                    </button>
                  )}

                {editingPostmortem && (
                  <>
                    <button
                      type="button"
                      className="postmortems-refresh"
                      onClick={() => setEditingPostmortem(false)}
                    >
                      Cancel editing
                    </button>

                    <button
                      type="button"
                      className="postmortem-create-button"
                      onClick={savePostmortem}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                  </>
                )}

                {!editingPostmortem &&
                  selectedPostmortem.status === "draft" &&
                  canManage && (
                    <button
                      type="button"
                      className="postmortem-create-button"
                      onClick={() => changePostmortemStatus("in_review")}
                      disabled={saving}
                    >
                      Submit for review
                    </button>
                  )}

                {!editingPostmortem &&
                  selectedPostmortem.status === "in_review" &&
                  isAdmin && (
                    <>
                      <button
                        type="button"
                        className="postmortems-refresh"
                        onClick={() => changePostmortemStatus("draft")}
                        disabled={saving}
                      >
                        Return to draft
                      </button>

                      <button
                        type="button"
                        className="postmortem-create-button"
                        onClick={() => changePostmortemStatus("published")}
                        disabled={saving}
                      >
                        Publish postmortem
                      </button>
                    </>
                  )}
              </div>

              <form
                className="postmortem-detail-form"
                onSubmit={savePostmortem}
              >
                {[
                  ["title", "Title"],
                  ["summary", "Summary"],
                  ["impact", "Impact"],
                  ["rootCause", "Root cause"],
                  ["contributingFactors", "Contributing factors"],
                  ["resolution", "Resolution"],
                  ["lessonsLearned", "Lessons learned"],
                ].map(([field, label]) => (
                  <label key={field}>
                    {label}
                    {editingPostmortem ? (
                      <textarea
                        name={field}
                        value={detailForm[field]}
                        onChange={updateDetailField}
                        rows={field === "title" ? 2 : 4}
                        maxLength={field === "rootCause" ? 5000 : field === "title" ? 200 : 3000}
                        required={["title", "summary", "impact", "rootCause", "resolution"].includes(field)}
                      />
                    ) : (
                      <div className="postmortem-detail-value">
                        {selectedPostmortem[field] || "Not provided"}
                      </div>
                    )}
                  </label>
                ))}
              </form>

              <div className="postmortem-detail-meta">
                <span>Created: {formatDate(selectedPostmortem.createdAt)}</span>
                <span>Last updated: {formatDate(selectedPostmortem.updatedAt)}</span>
                {selectedPostmortem.publishedAt && (
                  <span>Published: {formatDate(selectedPostmortem.publishedAt)}</span>
                )}
              </div>


            <div className="postmortems-section-heading">
                <div>
                    <h2>Corrective actions</h2>
                    <p>{actions.length} actions linked to this postmortem.</p>
                </div>

                {canManage && selectedPostmortem.status !== "published" && (
                    <button
                    type="button"
                    className="postmortem-create-button"
                    onClick={() => {
                        resetActionForm();
                        setShowActionForm(true);
                    }}
                    disabled={actionSaving}
                    >
                    Add corrective action
                    </button>
                )}
                </div>

                {showActionForm && (
                <form
                    className="postmortem-form"
                    onSubmit={
                    editingActionId ? handleUpdateAction : handleCreateAction
                    }
                >
                    <h3>
                    {editingActionId ? "Edit corrective action" : "New corrective action"}
                    </h3>

                    <label>
                    Title
                    <input
                        name="title"
                        value={actionForm.title}
                        onChange={updateActionField}
                        minLength={3}
                        maxLength={200}
                        required
                    />
                    </label>

                    <label>
                    Description
                    <textarea
                        name="description"
                        value={actionForm.description}
                        onChange={updateActionField}
                        maxLength={3000}
                        required
                    />
                    </label>

                    <label>
                    Priority
                    <select
                        name="priority"
                        value={actionForm.priority}
                        onChange={updateActionField}
                    >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                    </select>
                    </label>

                    <label>
                    Due date
                    <input
                        type="date"
                        name="dueDate"
                        value={actionForm.dueDate}
                        onChange={updateActionField}
                    />
                    </label>

                    <div className="postmortem-detail-actions">
                    <button type="submit" disabled={actionSaving}>
                        {actionSaving ? "Saving..." : "Save action"}
                    </button>
                    <button
                        type="button"
                        onClick={resetActionForm}
                        disabled={actionSaving}
                    >
                        Cancel
                    </button>
                    </div>
                </form>
                )}

                {actions.length === 0 ? (
                <div className="postmortems-empty">
                    <h3>No corrective actions yet</h3>
                    <p>
                    Add corrective actions to track the improvements identified
                    during this analysis.
                    </p>
                </div>
                ) : (
                <div className="postmortems-list">
                    {actions.map((action) => {
                    const isActive = ["open", "in_progress"].includes(action.status);

                    return (
                        <div className="postmortem-card" key={action.id}>
                        <div className="postmortem-card-main">
                            <h3>{action.title}</h3>
                            <p>{action.description}</p>
                            <p>
                            {action.priority} priority Â· {action.status.replace("_", " ")}
                            </p>
                            <p>
                            {action.assignedTo === user?.id
                                ? "Assigned to you"
                                : action.assignedTo
                                ? "Assigned to another user"
                                : "Unassigned"}
                            </p>
                            {action.completedAt && (
                            <p>Completed: {formatDate(action.completedAt)}</p>
                            )}
                        </div>

                        <span className="postmortem-card-date">
                            Due: {formatDate(action.dueDate)}
                        </span>

                        {canManage && (
                            <div className="postmortem-detail-actions">
                            {isActive && (
                                <>
                                <button
                                    type="button"
                                    onClick={() => startEditingAction(action)}
                                    disabled={actionSaving || editingActionId === action.id}
                                >
                                    Edit
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleActionAssignment(action)}
                                    disabled={actionSaving}
                                >
                                    {action.assignedTo === user?.id
                                    ? "Unassign"
                                    : "Assign to me"}
                                </button>
                                </>
                            )}

                            {action.status === "open" && (
                                <button
                                type="button"
                                onClick={() => handleActionStatus(action, "in_progress")}
                                disabled={actionSaving}
                                >
                                Start work
                                </button>
                            )}

                            {action.status === "in_progress" && (
                                <button
                                type="button"
                                onClick={() => handleActionStatus(action, "completed")}
                                disabled={actionSaving}
                                >
                                Mark completed
                                </button>
                            )}

                            {isActive && (
                                <button
                                type="button"
                                onClick={() => handleActionStatus(action, "cancelled")}
                                disabled={actionSaving}
                                >
                                Cancel action
                                </button>
                            )}
                            </div>
                        )}
                        </div>
                    );
                    })}
                </div>
                )}

            </>
          )}
        </section>
      )}

    </div>
  );
}

export default PostmortemsPage;

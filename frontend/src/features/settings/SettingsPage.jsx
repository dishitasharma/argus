
import { useAuth } from "../auth/useAuth";
import "./SettingsPage.css";

function SettingsPage() {
  const { user } = useAuth();

  const initials = user?.name
    ?.split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="settings-page">
      <div className="settings-heading">
        <div>
          <h2>Settings</h2>
          <p>Manage your Argus account and workspace information.</p>
        </div>
      </div>

      <section className="settings-card">
        <div className="settings-card-heading">
          <div>
            <h3>Profile information</h3>
            <p>Your authenticated Argus account details.</p>
          </div>
        </div>

        <div className="settings-profile">
          <div className="settings-avatar">
            {initials || "U"}
          </div>
          <div>
            <h3>{user?.name || "Unknown user"}</h3>
            <span>{user?.role || "Unknown role"}</span>
          </div>
        </div>

        <div className="settings-fields">
          <div className="settings-field">
            <span>Full name</span>
            <strong>{user?.name || "Not available"}</strong>
          </div>

          <div className="settings-field">
            <span>Email address</span>
            <strong>{user?.email || "Not available"}</strong>
          </div>

          <div className="settings-field">
            <span>Account role</span>
            <strong>{user?.role || "Not available"}</strong>
          </div>

          <div className="settings-field">
            <span>Account status</span>
            <strong className={user?.isActive ? "account-active" : "account-inactive"}>
              {user?.isActive ? "Active" : "Inactive"}
            </strong>
          </div>

          <div className="settings-field">
            <span>Member since</span>
            <strong>
              {user?.createdAt
                ? new Date(user.createdAt).toLocaleDateString()
                : "Not available"}
            </strong>
          </div>
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card-heading">
          <div>
            <h3>Workspace information</h3>
            <p>Current Argus workspace configuration.</p>
          </div>
        </div>

        <div className="settings-fields">
          <div className="settings-field">
            <span>Application</span>
            <strong>Argus</strong>
          </div>

          <div className="settings-field">
            <span>Environment</span>
            <strong>Development</strong>
          </div>

          <div className="settings-field">
            <span>Access control</span>
            <strong>Role-based permissions</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export default SettingsPage;

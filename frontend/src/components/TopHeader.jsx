import { useAuth } from "../features/auth/useAuth";

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
    </svg>
  );
}

function TopHeader({ pageTitle }) {
  const { user, logout } = useAuth();

  const initials = user?.name
    ?.split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = () => {
    logout();
  };

  return (
    <header className="top-header">
      <div className="header-title-group">
        <span className="eyebrow">Operations workspace</span>
        <h1>{pageTitle}</h1>
      </div>

      <div className="header-actions">
        <label className="search-field">
          <span className="sr-only">Search Argus</span>
          <SearchIcon />
          <input type="search" placeholder="Search services, incidents..." />
          <kbd>Ctrl K</kbd>
        </label>

        <button className="icon-button notification-button" type="button" aria-label="Notifications">
          <BellIcon />
        </button>

        <div className="profile-area">
          <div className="avatar" aria-hidden="true">
            {initials || "U"}
          </div>

          <div className="profile-copy">
            <strong>{user?.name || "User"}</strong>
            <span>{user?.role || "Engineer"}</span>
          </div>

          <button
            className="logout-button"
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

export default TopHeader;

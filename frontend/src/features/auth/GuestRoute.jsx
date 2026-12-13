import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./useAuth";

function GuestRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="auth-loading">Loading Argus...</div>;
  }

  return user ? <Navigate to="/" replace /> : <Outlet />;
}

export default GuestRoute;

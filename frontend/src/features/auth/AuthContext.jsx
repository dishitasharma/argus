import { useEffect, useState } from "react";
import AuthContext from "./contextStore";
import { apiRequest } from "../../lib/api";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      const token = sessionStorage.getItem("argus_token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await apiRequest("/auth/me");
        setUser(response.data.user);
      } catch {
        sessionStorage.removeItem("argus_token");
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const response = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    sessionStorage.setItem("argus_token", response.data.token);
    setUser(response.data.user);

    return response.data.user;
  };

  const register = async (name, email, password) => {
    const response = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });

    return response.data.user;
  };

  const logout = () => {
    sessionStorage.removeItem("argus_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

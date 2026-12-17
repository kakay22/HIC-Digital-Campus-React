import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  APPLICANT_EXPIRED_EVENT,
  APPLICANT_KEYS,
} from "../api/applicantClient";
import { admissionService } from "../services/admissionService";

const ApplicantAuthContext = createContext(null);

export function ApplicantAuthProvider({ children }) {
  const [applicant, setApplicant] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(APPLICANT_KEYS.access);
    sessionStorage.removeItem(APPLICANT_KEYS.refresh);
    setApplicant(null);
  }, []);

  const login = async (email, password) => {
    const data = await admissionService.login(email, password);

    sessionStorage.setItem(APPLICANT_KEYS.access, data.access);
    sessionStorage.setItem(APPLICANT_KEYS.refresh, data.refresh);
    setApplicant(data.user);

    return data.user;
  };

  const logout = async () => {
    const refresh = sessionStorage.getItem(APPLICANT_KEYS.refresh);

    try {
      if (refresh) await admissionService.logout(refresh);
    } catch {
      // Signing out locally is enough if the server call fails.
    } finally {
      clearSession();
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!sessionStorage.getItem(APPLICANT_KEYS.access)) {
        setLoading(false);
        return;
      }

      try {
        const me = await admissionService.me();
        if (!cancelled) setApplicant(me);
      } catch {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  useEffect(() => {
    window.addEventListener(APPLICANT_EXPIRED_EVENT, clearSession);

    return () => {
      window.removeEventListener(APPLICANT_EXPIRED_EVENT, clearSession);
    };
  }, [clearSession]);

  return (
    <ApplicantAuthContext.Provider
      value={{ applicant, loading, login, logout }}
    >
      {children}
    </ApplicantAuthContext.Provider>
  );
}

export function useApplicant() {
  const context = useContext(ApplicantAuthContext);

  if (!context) {
    throw new Error("useApplicant must be used inside ApplicantAuthProvider");
  }

  return context;
}

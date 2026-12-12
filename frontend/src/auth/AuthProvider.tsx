import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Auth0Provider, useAuth0 } from '@auth0/auth0-react';
import { apiGet } from '../services/api';

interface ApplicationAuthValue {
  configured: boolean;
  loading: boolean;
  authenticated: boolean;
  authorized: boolean;
  login: () => Promise<void>;
  logout: () => void;
  getAccessToken: () => Promise<string | undefined>;
}

const unavailableAuth: ApplicationAuthValue = {
  configured: false,
  loading: false,
  authenticated: false,
  authorized: false,
  login: async () => undefined,
  logout: () => undefined,
  getAccessToken: async () => undefined,
};

const ApplicationAuthContext = createContext<ApplicationAuthValue>(unavailableAuth);

function Auth0StateBridge({ children }: { children: ReactNode }) {
  const {
    isLoading,
    isAuthenticated,
    loginWithRedirect,
    logout,
    getAccessTokenSilently,
  } = useAuth0();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;
    setAuthorized(false);
    if (!isAuthenticated) return () => { active = false; };

    void (async () => {
      try {
        const accessToken = await getAccessTokenSilently();
        if (!accessToken) return;
        const status = await apiGet<{ authenticated: boolean; authorized: boolean }>(
          'auth/session',
          undefined,
          accessToken,
        );
        if (active) setAuthorized(status.authenticated === true && status.authorized === true);
      } catch {
        if (active) setAuthorized(false);
      }
    })();

    return () => { active = false; };
  }, [isAuthenticated, getAccessTokenSilently]);

  const value: ApplicationAuthValue = {
    configured: true,
    loading: isLoading,
    authenticated: isAuthenticated,
    authorized,
    login: () => loginWithRedirect(),
    logout: () => {
      void logout({ logoutParams: { returnTo: window.location.origin } });
    },
    getAccessToken: async () => {
      if (!isAuthenticated) return undefined;
      return (await getAccessTokenSilently()) ?? undefined;
    },
  };

  return (
    <ApplicationAuthContext.Provider value={value}>
      {children}
    </ApplicationAuthContext.Provider>
  );
}

export function ApplicationAuthProvider({ children }: { children: ReactNode }) {
  const domain = import.meta.env.VITE_AUTH0_DOMAIN?.trim();
  const clientId = import.meta.env.VITE_AUTH0_CLIENT_ID?.trim();
  const audience = import.meta.env.VITE_AUTH0_AUDIENCE?.trim();

  // The public dashboard and GET requests remain available without Auth0.
  // The backend remains authoritative and keeps all writes disabled by default.
  if (!domain || !clientId || !audience) {
    return (
      <ApplicationAuthContext.Provider value={unavailableAuth}>
        {children}
      </ApplicationAuthContext.Provider>
    );
  }

  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience,
        scope: 'openid profile email offline_access',
      }}
      cacheLocation="memory"
      useRefreshTokens
    >
      <Auth0StateBridge>{children}</Auth0StateBridge>
    </Auth0Provider>
  );
}

export function useApplicationAuth(): ApplicationAuthValue {
  return useContext(ApplicationAuthContext);
}

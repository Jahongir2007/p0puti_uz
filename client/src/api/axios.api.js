import axios from "axios";
import { useAuthStore } from "../stores/auth.store";
import { useSessionStore } from "../stores/session.store";
import { useRateLimitStore } from "../stores/rateLimit.store";

// Opens <SessionExpiredModal />. Safe to call many times: it's one flag.
function showSessionExpired(){
  useSessionStore.getState().markExpired();
}

// "Retry-After: 120" → 120 (seconds), or null. The browser only lets the app read this header
// when the API lists it in Access-Control-Expose-Headers.
function retryAfterSeconds(response){
  const value = Number(response?.headers?.get?.("retry-after") ?? response?.headers?.["retry-after"]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// The app already shows a sheet for these errors (session expired, too many requests),
// so a page shouldn't show its own error on top of it
export const alreadyShown = (error) => Boolean(error?.sessionExpired || error?.rateLimited);

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

let logInProgress = null;

async function LoginAgain(){
  const initData = window.Telegram?.WebApp?.initData;
  const res = await api.post("/auth/telegram", { initData });
  const { user, accessToken } = res.data.user.data;
  useAuthStore.getState().setAuth(user, accessToken);
  return accessToken;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const request = error.config;

    // Too many requests: say so once, for the whole app. Never retried: that would only add to the count.
    if(error.response?.status === 429){
      error.rateLimited = true;
      useRateLimitStore.getState().markLimited(retryAfterSeconds(error.response));
      throw error;
    }

    const is401 = error.response?.status === 401;
    const isLoginCall = request?.url?.includes("/auth/telegram");

    if(!is401 || isLoginCall || request._retried) throw error;

    request._retried = true;
    logInProgress ??= LoginAgain().finally(() => (logInProgress = null));
    let token;
    try{
      token = await logInProgress;
    }catch(loginError){
      if(loginError.response?.status === 401){
        error.sessionExpired = true;
        showSessionExpired();
      }
      if(loginError.rateLimited) error.rateLimited = true; // its sheet is already showing
      throw error;
    }
    
    request.headers.Authorization = `Bearer ${token}`;
    return api(request);
  } 
);
export default api;
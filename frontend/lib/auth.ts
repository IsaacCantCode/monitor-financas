const USER_KEY = "monitor_user";

export type User = {
  id: string;
  email: string;
  created_at: string;
};

export function saveUser(user: User) {
  if (typeof window !== "undefined") {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearUser() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(USER_KEY);
  }
}
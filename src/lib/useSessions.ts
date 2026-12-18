import { useQuery } from "@tanstack/react-query";
import { fetchSessions } from "./data";
import { useAuth } from "./auth";

export const useSessions = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["sessions", user?.id],
    queryFn: () => fetchSessions(),
    enabled: !!user,
    staleTime: 15_000,
  });
};

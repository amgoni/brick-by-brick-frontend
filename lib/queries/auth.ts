import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sendSmsCode, signIn, signOut, verifyCode } from "@/lib/api/auth";

export const useSignIn = () => useMutation({ mutationFn: signIn });

export const useSmsCode = () => useMutation({ mutationFn: sendSmsCode });

/** Signed in: everything cached was fetched as nobody in particular, so it all refetches. */
export function useVerifyCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: verifyCode,
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Signed out: nothing of theirs stays in the browser. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSettled: () => queryClient.clear(),
  });
}

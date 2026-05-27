
-- Harden user_roles: admins can only READ. Writes restricted to service_role (server-side only).
DROP POLICY IF EXISTS admin_all_user_roles ON public.user_roles;

CREATE POLICY admin_select_user_roles
ON public.user_roles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Defense-in-depth: trigger that blocks role writes unless executed by service_role
-- (server-side code using supabaseAdmin / SECURITY DEFINER bypasses this check).
CREATE OR REPLACE FUNCTION public.prevent_role_self_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'authenticated' THEN
    RAISE EXCEPTION 'Role assignment is not allowed for end users';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_role_self_assignment_trg ON public.user_roles;
CREATE TRIGGER prevent_role_self_assignment_trg
BEFORE INSERT OR UPDATE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_role_self_assignment();

-- Reservations: public booking goes through a server function using the service role.
-- Explicitly DENY any direct client access (anon/authenticated) by ensuring the
-- only existing policy stays admin-only. Revoke any privileges from anon to make
-- the data path unambiguous: nobody can read/write reservations from the client.
REVOKE ALL ON public.reservations FROM anon;
REVOKE ALL ON public.blocked_dates FROM anon;
REVOKE ALL ON public.weekly_schedule FROM anon;
REVOKE ALL ON public.study_types FROM anon;
REVOKE ALL ON public.user_roles FROM anon;

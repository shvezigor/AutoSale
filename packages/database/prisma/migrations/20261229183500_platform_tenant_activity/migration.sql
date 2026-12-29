-- Match the directory's aggregate-only boundary. Never join by user across tenants.
CREATE FUNCTION public.platform_tenant_activity()
RETURNS TABLE (
  tenant_id uuid,
  last_login_at timestamptz,
  last_seen_at timestamptz,
  last_profile_at timestamptz,
  last_connection_at timestamptz,
  last_catalogue_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  WITH visits AS (
    SELECT s.tenant_id, max(s.created_at) AS login_at, max(s.last_seen_at) AS seen_at
    FROM public.sessions s
    WHERE s.tenant_id IS NOT NULL
    GROUP BY s.tenant_id
  ), actions AS (
    SELECT a.tenant_id,
      max(a.created_at) FILTER (WHERE a.action IN ('PROFILE_UPDATED','PROFILE_AVATAR_REPLACED','PROFILE_AVATAR_REMOVED')) AS profile_at,
      max(a.created_at) FILTER (WHERE a.action IN ('INSTAGRAM_CONNECTED','FACEBOOK_CONNECTED','GOOGLE_CONNECT_COMPLETED','TIKTOK_CONNECTED')) AS connection_at
    FROM public.security_audit_logs a
    WHERE a.tenant_id IS NOT NULL AND a.user_id IS NOT NULL AND a.actor = 'USER' AND a.result = 'SUCCESS'
    GROUP BY a.tenant_id
  ), sources AS (
    SELECT c.tenant_id, max(c.created_at) AS catalogue_at
    FROM public.catalogue_sources c WHERE c.created_by_user_id IS NOT NULL
    GROUP BY c.tenant_id
  )
  SELECT t.id, v.login_at AT TIME ZONE 'UTC', v.seen_at AT TIME ZONE 'UTC',
    a.profile_at AT TIME ZONE 'UTC', a.connection_at AT TIME ZONE 'UTC', c.catalogue_at AT TIME ZONE 'UTC'
  FROM public.tenants t
  LEFT JOIN visits v ON t.id = v.tenant_id
  LEFT JOIN actions a ON t.id = a.tenant_id
  LEFT JOIN sources c ON t.id = c.tenant_id;
$function$;
REVOKE ALL ON FUNCTION public.platform_tenant_activity() FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'autosale_api') THEN
    GRANT EXECUTE ON FUNCTION public.platform_tenant_activity() TO autosale_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'autosale_worker') THEN
    REVOKE ALL ON FUNCTION public.platform_tenant_activity() FROM autosale_worker;
  END IF;
END
$roles$;

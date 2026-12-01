-- Resolve the session from an MVCC snapshot; write its activity timestamp only
-- when the 15-minute throttle has elapsed. Unchanged UPDATEs lock the same
-- session row on every concurrent page/API request.
CREATE OR REPLACE FUNCTION public.api_resolve_session(p_token_hash text, p_now timestamp with time zone)
RETURNS TABLE (
  session_id uuid,
  user_id uuid,
  tenant_id uuid,
  email text,
  display_name text,
  platform_role text,
  membership_role text,
  locale text,
  avatar_storage_key text,
  avatar_checksum text
)
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  WITH authorized AS (
    SELECT
      session."id" AS session_id,
      session."user_id",
      session."tenant_id",
      app_user."email",
      app_user."name" AS display_name,
      app_user."platform_role"::text AS platform_role,
      membership."role"::text AS membership_role,
      app_user."locale",
      app_user."avatar_storage_key",
      app_user."avatar_checksum"
    FROM public."sessions" AS session
    JOIN public."users" AS app_user ON app_user."id" = session."user_id"
    LEFT JOIN public."tenants" AS tenant ON tenant."id" = session."tenant_id"
    LEFT JOIN public."tenant_memberships" AS membership
      ON membership."tenant_id" = session."tenant_id"
      AND membership."user_id" = session."user_id"
    WHERE session."token_hash" = p_token_hash
      AND session."revoked_at" IS NULL
      AND session."expires_at" > p_now
      AND app_user."status"::text = 'ACTIVE'
      AND (
        (session."tenant_id" IS NULL AND app_user."platform_role"::text = 'PLATFORM_ADMIN')
        OR (
          tenant."status"::text = 'ACTIVE'
          AND membership."status"::text = 'ACTIVE'
        )
      )
  ), touched AS (
    UPDATE public."sessions" AS session
    SET "last_seen_at" = p_now AT TIME ZONE 'UTC'
    FROM authorized
    WHERE session."id" = authorized.session_id
      AND session."last_seen_at" <= (p_now AT TIME ZONE 'UTC') - interval '15 minutes'
    RETURNING session."id"
  )
  SELECT
    authorized.session_id,
    authorized."user_id",
    authorized."tenant_id",
    authorized."email",
    authorized.display_name,
    authorized.platform_role,
    authorized.membership_role,
    authorized."locale",
    authorized."avatar_storage_key",
    authorized."avatar_checksum"
  FROM authorized
  CROSS JOIN (SELECT COUNT(*) FROM touched) AS touch_count;
$function$;

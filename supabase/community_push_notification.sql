-- ============================================================================
-- NaoFlix: Push Notification Komunitas (Forum) via OneSignal - PURE SQL
-- Jalankan seluruh isi file ini di Supabase Dashboard -> SQL Editor -> Run.
-- (Sama seperti push_notification_no_cli.sql untuk DM; ganti REST API Key
--  di bawah dengan REST API Key OneSignal Anda.)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1) Notifikasi saat ada komentar / balasan baru di forum
CREATE OR REPLACE FUNCTION public.handle_forum_comment_push_notification()
RETURNS trigger AS $$
DECLARE
  v_recipient_id uuid;
  v_actor_name text;
  v_post_title text;
  v_post_author uuid;
  v_parent_author uuid;
  v_body text;
  v_onesignal_app_id text := '2f7bbf66-dca5-4f88-b39f-d0a1de539e27';
  v_onesignal_rest_key text := 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI';
BEGIN
  IF v_onesignal_rest_key = 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI' OR v_onesignal_rest_key IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM 'active' THEN
    RETURN NEW;
  END IF;

  SELECT author_id, title INTO v_post_author, v_post_title
  FROM public.forum_posts
  WHERE id = NEW.post_id;

  IF v_post_author IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_id IS NOT NULL THEN
    SELECT author_id INTO v_parent_author
    FROM public.forum_comments
    WHERE id = NEW.parent_id;
  END IF;

  v_recipient_id := COALESCE(v_parent_author, v_post_author);

  -- Jangan kirim notifikasi ke diri sendiri atau jika thread sudah dihapus
  IF v_recipient_id IS NULL OR v_recipient_id = NEW.author_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(display_name, username, 'Seseorang') INTO v_actor_name
  FROM public.profiles
  WHERE id = NEW.author_id;

  v_body := COALESCE(NULLIF(btrim(NEW.body), ''), 'Mengirim gambar');
  IF NEW.parent_id IS NOT NULL THEN
    v_body := 'Membalas komentar: ' || v_body;
  ELSE
    v_body := 'Mengomentari "' || COALESCE(v_post_title, 'postinganmu') || '": ' || v_body;
  END IF;

  PERFORM net.http_post(
    url := 'https://onesignal.com/api/v1/notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Basic ' || v_onesignal_rest_key
    ),
    body := jsonb_build_object(
      'app_id', v_onesignal_app_id,
      'include_aliases', jsonb_build_object('external_id', jsonb_build_array(v_recipient_id::text)),
      'target_channel', 'push',
      'headings', jsonb_build_object('en', COALESCE(v_actor_name, 'NaoFlix')),
      'contents', jsonb_build_object('en', LEFT(v_body, 140)),
      'data', jsonb_build_object(
        'type', 'forum_reply',
        'postId', NEW.post_id::text,
        'commentId', NEW.id::text
      )
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_forum_comment_push_notification ON public.forum_comments;
CREATE TRIGGER trg_forum_comment_push_notification
  AFTER INSERT ON public.forum_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_forum_comment_push_notification();

-- 2) Notifikasi saat postingan disukai (upvote)
CREATE OR REPLACE FUNCTION public.handle_forum_post_vote_push_notification()
RETURNS trigger AS $$
DECLARE
  v_recipient_id uuid;
  v_actor_name text;
  v_post_title text;
  v_onesignal_app_id text := '2f7bbf66-dca5-4f88-b39f-d0a1de539e27';
  v_onesignal_rest_key text := 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI';
BEGIN
  IF v_onesignal_rest_key = 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI' OR v_onesignal_rest_key IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.value IS DISTINCT FROM 1 THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.value = 1 THEN
    RETURN NEW;
  END IF;

  SELECT author_id, title INTO v_recipient_id, v_post_title
  FROM public.forum_posts
  WHERE id = NEW.post_id AND status = 'active';

  IF v_recipient_id IS NULL OR v_recipient_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(display_name, username, 'Seseorang') INTO v_actor_name
  FROM public.profiles
  WHERE id = NEW.user_id;

  PERFORM net.http_post(
    url := 'https://onesignal.com/api/v1/notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Basic ' || v_onesignal_rest_key
    ),
    body := jsonb_build_object(
      'app_id', v_onesignal_app_id,
      'include_aliases', jsonb_build_object('external_id', jsonb_build_array(v_recipient_id::text)),
      'target_channel', 'push',
      'headings', jsonb_build_object('en', COALESCE(v_actor_name, 'NaoFlix')),
      'contents', jsonb_build_object('en', 'Menyukai postinganmu: ' || COALESCE(v_post_title, 'Postingan')),
      'data', jsonb_build_object(
        'type', 'forum_post',
        'postId', NEW.post_id::text
      )
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_forum_post_vote_push_notification ON public.forum_post_votes;
CREATE TRIGGER trg_forum_post_vote_push_notification
  AFTER INSERT OR UPDATE OF value ON public.forum_post_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_forum_post_vote_push_notification();

-- 3) Notifikasi saat komentar disukai (upvote)
CREATE OR REPLACE FUNCTION public.handle_forum_comment_vote_push_notification()
RETURNS trigger AS $$
DECLARE
  v_recipient_id uuid;
  v_actor_name text;
  v_post_id uuid;
  v_comment_body text;
  v_onesignal_app_id text := '2f7bbf66-dca5-4f88-b39f-d0a1de539e27';
  v_onesignal_rest_key text := 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI';
BEGIN
  IF v_onesignal_rest_key = 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI' OR v_onesignal_rest_key IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.value IS DISTINCT FROM 1 THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.value = 1 THEN
    RETURN NEW;
  END IF;

  SELECT author_id, post_id, body INTO v_recipient_id, v_post_id, v_comment_body
  FROM public.forum_comments
  WHERE id = NEW.comment_id AND status = 'active';

  IF v_recipient_id IS NULL OR v_recipient_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(display_name, username, 'Seseorang') INTO v_actor_name
  FROM public.profiles
  WHERE id = NEW.user_id;

  PERFORM net.http_post(
    url := 'https://onesignal.com/api/v1/notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Basic ' || v_onesignal_rest_key
    ),
    body := jsonb_build_object(
      'app_id', v_onesignal_app_id,
      'include_aliases', jsonb_build_object('external_id', jsonb_build_array(v_recipient_id::text)),
      'target_channel', 'push',
      'headings', jsonb_build_object('en', COALESCE(v_actor_name, 'NaoFlix')),
      'contents', jsonb_build_object('en', 'Menyukai komentarmu: ' || LEFT(COALESCE(v_comment_body, 'Komentar'), 100)),
      'data', jsonb_build_object(
        'type', 'forum_reply',
        'postId', v_post_id::text,
        'commentId', NEW.comment_id::text
      )
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_forum_comment_vote_push_notification ON public.forum_comment_votes;
CREATE TRIGGER trg_forum_comment_vote_push_notification
  AFTER INSERT OR UPDATE OF value ON public.forum_comment_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_forum_comment_vote_push_notification();

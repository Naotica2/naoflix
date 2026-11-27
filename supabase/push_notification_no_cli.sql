-- ============================================================================
-- NaoFlix: Push Notification OneSignal TANPA CLI (100% PURE SQL)
-- Cukup copy-paste seluruh isi file ini ke Supabase Dashboard -> SQL Editor -> Run!
-- ============================================================================

-- 1. Aktifkan ekstensi HTTP asynchronous resmi bawaan Supabase (pg_net)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Trigger auto-bump room obrolan DM ke paling atas saat pesan baru masuk
CREATE OR REPLACE FUNCTION public.handle_dm_message_bump_channel()
RETURNS trigger AS $$
BEGIN
  UPDATE public.dm_channels
  SET updated_at = NEW.created_at
  WHERE id = NEW.channel_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_dm_message_bump_channel ON public.dm_messages;
CREATE TRIGGER trg_dm_message_bump_channel
  AFTER INSERT ON public.dm_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_dm_message_bump_channel();

-- 3. Trigger otomatis kirim notifikasi HP via OneSignal REST API (Non-blocking)
CREATE OR REPLACE FUNCTION public.handle_dm_push_notification_onesignal()
RETURNS trigger AS $$
DECLARE
  v_receiver_id uuid;
  v_sender_name text;
  -- App ID diambil dari .env Anda
  v_onesignal_app_id text := '2f7bbf66-dca5-4f88-b39f-d0a1de539e27';
  -- GANTI teks di bawah dengan REST API Key Anda dari OneSignal (Settings -> Keys & IDs)
  v_onesignal_rest_key text := 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI';
BEGIN
  -- Jangan kirim jika REST API key belum diisi
  IF v_onesignal_rest_key = 'ISI_REST_API_KEY_ONESIGNAL_ANDA_DISINI' OR v_onesignal_rest_key IS NULL THEN
    RETURN NEW;
  END IF;

  -- Cari penerima pesan (orang yang dituju)
  SELECT 
    CASE 
      WHEN sender_id = NEW.user_id THEN receiver_id 
      ELSE sender_id 
    END INTO v_receiver_id
  FROM public.dm_channels
  WHERE id = NEW.channel_id;

  -- Ambil nama tampilan pengirim
  SELECT COALESCE(display_name, username, 'Seseorang') INTO v_sender_name
  FROM public.profiles
  WHERE id = NEW.user_id;

  -- Kirim notifikasi OneSignal di latar belakang secara instan
  IF v_receiver_id IS NOT NULL THEN
    PERFORM net.http_post(
      url := 'https://onesignal.com/api/v1/notifications',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Basic ' || v_onesignal_rest_key
      ),
      body := jsonb_build_object(
        'app_id', v_onesignal_app_id,
        'include_aliases', jsonb_build_object('external_id', jsonb_build_array(v_receiver_id::text)),
        'target_channel', 'push',
        'headings', jsonb_build_object('en', v_sender_name),
        'contents', jsonb_build_object('en', LEFT(COALESCE(NEW.text, 'Mengirim pesan'), 100)),
        'data', jsonb_build_object(
          'type', 'dm',
          'channel_id', NEW.channel_id::text,
          'sender_id', NEW.user_id::text
        )
      )
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_dm_push_notification_onesignal ON public.dm_messages;
CREATE TRIGGER trg_dm_push_notification_onesignal
  AFTER INSERT ON public.dm_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_dm_push_notification_onesignal();

/*
# Create parking simulation settings

1. New Tables
- `parking_settings`
- `id` (text, singleton key for the shared application settings)
- `settings` (jsonb, validated simulation settings)
- `updated_at` (timestamptz, last save time)

2. Security
- Enable row level security on `parking_settings`.
- Grant CRUD access to anon and authenticated because this app has no sign-in screen and the settings are intentionally shared for the single-tenant simulation.
- Add separate policies for SELECT, INSERT, UPDATE, and DELETE.

3. Important notes
- The singleton row uses the stable key `default`.
- The initial values match the assignment defaults and can be replaced by the settings screen.
*/

CREATE TABLE IF NOT EXISTS public.parking_settings (
  id text PRIMARY KEY,
  settings jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.parking_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.parking_settings TO anon, authenticated;

DROP POLICY IF EXISTS "Public can read parking settings" ON public.parking_settings;
CREATE POLICY "Public can read parking settings"
ON public.parking_settings FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can create parking settings" ON public.parking_settings;
CREATE POLICY "Public can create parking settings"
ON public.parking_settings FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can update parking settings" ON public.parking_settings;
CREATE POLICY "Public can update parking settings"
ON public.parking_settings FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete parking settings" ON public.parking_settings;
CREATE POLICY "Public can delete parking settings"
ON public.parking_settings FOR DELETE
TO anon, authenticated
USING (true);

INSERT INTO public.parking_settings (id, settings)
VALUES (
  'default',
  '{"places":3,"minStay":5,"maxStay":10,"creationCost":100,"maintenanceCost":20,"ratePerSecond":40,"maxQueueLength":5,"maxWait":10,"peakEnabled":true,"normalPeriod":60,"peakPeriod":30,"normalArrivalInterval":3,"peakArrivalInterval":1,"constantArrivalInterval":3,"simulationDuration":900}'::jsonb
)
ON CONFLICT (id) DO NOTHING;
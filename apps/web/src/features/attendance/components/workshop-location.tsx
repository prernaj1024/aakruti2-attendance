"use client";

import { useEffect, useState, type FormEvent } from "react";
import { format, type Messages } from "@aakruti/i18n";
import { Alert, Button, Card, FormField, Input, MapPin } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Settings = { name: string; lat: number | null; lng: number | null; radiusMeters: number };
type Props = { t: Messages };

/** Admin sets the workshop's centre point and the allowed radius for check-in. */
export function WorkshopLocation({ t }: Props) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("100");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  // What's stored now: Save stays disabled until something differs.
  const [saved, setSaved] = useState({ lat: "", lng: "", radius: "100" });

  useEffect(() => {
    void api<Settings>("/settings/workplace").then((s) => {
      const stored = { lat: s.lat === null ? "" : String(s.lat), lng: s.lng === null ? "" : String(s.lng), radius: String(s.radiusMeters) };
      setLat(stored.lat);
      setLng(stored.lng);
      setRadius(stored.radius);
      setSaved(stored);
    });
  }, []);

  function useMyLocation() {
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(6));
        setLng(p.coords.longitude.toFixed(6));
        setAccuracy(Math.round(p.coords.accuracy));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setMessage({ tone: "danger", text: t.errors.location_denied });
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/settings/workplace", {
        method: "PUT",
        body: { lat: Number(lat), lng: Number(lng), radiusMeters: Number(radius) },
      });
      setSaved({ lat, lng, radius });
      setMessage({ tone: "success", text: t.workshop.saved });
    } catch (err) {
      setMessage({ tone: "danger", text: errorMessage(t, err) });
    } finally {
      setBusy(false);
    }
  }

  const valid = lat !== "" && lng !== "" && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));
  const changed = lat !== saved.lat || lng !== saved.lng || radius !== saved.radius;

  return (
    <Card className="rounded-2xl p-6 sm:p-8">
      <form onSubmit={save} className="flex flex-col gap-5" noValidate>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" loading={locating} leadingIcon={<MapPin className="size-4" aria-hidden />} onClick={useMyLocation}>
            {locating ? t.workshop.locating : t.workshop.useMyLocation}
          </Button>
          {accuracy !== null && <span className="text-sm text-text-muted">{format(t.workshop.accuracy, { meters: accuracy })}</span>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t.workshop.latitude}>
            <Input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="19.076090" className="font-en tabular-nums" />
          </FormField>
          <FormField label={t.workshop.longitude}>
            <Input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="72.877426" className="font-en tabular-nums" />
          </FormField>
        </div>
        <FormField label={t.workshop.radius} hint={t.workshop.radiusHint}>
          <Input type="number" min={20} max={2000} inputMode="numeric" value={radius} onChange={(e) => setRadius(e.target.value)} className="max-w-40" />
        </FormField>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={busy} disabled={!valid || !changed}>
            {t.workshop.save}
          </Button>
          {valid && (
            <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="text-sm font-semibold">
              {t.workshop.openMap}
            </a>
          )}
        </div>
      </form>
    </Card>
  );
}

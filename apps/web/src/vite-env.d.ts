/** Vite runtime environment typings for static hosting. */
/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_GOPHER_PACK_TEMPLATE_URL?: string;
  readonly VITE_MAPILLARY_TOKEN?: string;
  readonly VITE_MQTT_BROKER?: string;
  readonly VITE_MQTT_USERNAME?: string;
  readonly VITE_MQTT_PASSWORD?: string;
  readonly VITE_ICE_SERVERS?: string;
}

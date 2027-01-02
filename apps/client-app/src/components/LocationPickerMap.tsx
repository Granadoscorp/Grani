import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { ARJONA_COORDINATES, type Coordinates } from '../types/address';

const locationIcon = L.divIcon({
  className: 'location-picker-marker',
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 36],
  iconAnchor: [14, 34],
});

interface LocationPickerMapProps {
  value: Coordinates | null;
  onChange: (coordinates: Coordinates) => void;
}

function MapClickHandler({ onChange }: Pick<LocationPickerMapProps, 'onChange'>) {
  useMapEvents({
    click(event) {
      onChange({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function MapViewSync({ position }: { position: Coordinates }) {
  const map = useMap();

  useEffect(() => {
    map.setView([position.lat, position.lng]);
  }, [map, position.lat, position.lng]);

  return null;
}

export function LocationPickerMap({ value, onChange }: LocationPickerMapProps) {
  const [geolocationError, setGeolocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const position = value ?? ARJONA_COORDINATES;

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setGeolocationError('Este dispositivo no permite consultar la ubicación.');
      return;
    }

    setLocating(true);
    setGeolocationError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange({ lat: coords.latitude, lng: coords.longitude });
        setLocating(false);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGeolocationError('Permite el acceso a tu ubicación para usar esta opción.');
        } else if (error.code === error.TIMEOUT) {
          setGeolocationError('La ubicación tardó demasiado. Intenta de nuevo.');
        } else {
          setGeolocationError('No pudimos determinar tu ubicación. Intenta de nuevo.');
        }
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <div className="location-picker">
      <div
        className="location-picker-map"
        role="group"
        aria-label="Mapa interactivo para elegir el punto de entrega"
      >
        <MapContainer
          center={[position.lat, position.lng]}
          zoom={15}
          scrollWheelZoom={false}
          className="location-picker-leaflet"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapClickHandler onChange={onChange} />
          <MapViewSync position={position} />
          {value && (
            <Marker
              position={[value.lat, value.lng]}
              icon={locationIcon}
              draggable
              eventHandlers={{
                dragend(event) {
                  const marker = event.target as L.Marker;
                  const coordinates = marker.getLatLng();
                  onChange({ lat: coordinates.lat, lng: coordinates.lng });
                },
              }}
            />
          )}
        </MapContainer>
        <button
          type="button"
          className="btn btn--secondary location-picker-geolocation"
          onClick={useCurrentLocation}
          disabled={locating}
        >
          {locating ? 'Buscando…' : 'Usar mi ubicación'}
        </button>
      </div>
      <p className="field-hint">
        Toca el mapa para fijar el punto o arrastra el marcador. El mapa inicia en Arjona.
      </p>
      {value && (
        <p className="location-picker-coordinates">
          Punto guardado: {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
        </p>
      )}
      {geolocationError && (
        <p className="alert alert--error" role="alert">
          {geolocationError}
        </p>
      )}
    </div>
  );
}

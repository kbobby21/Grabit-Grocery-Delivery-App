import { useState, useEffect, useRef } from "react";

import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  TextField,
  IconButton,
  CircularProgress,
  InputAdornment,
  Divider,
  Stack,
} from "@mui/material";

import LocationOnRoundedIcon from "@mui/icons-material/LocationOnRounded";
import MyLocationRoundedIcon from "@mui/icons-material/MyLocationRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";

const DEFAULT_POSITION = [25.0, 85.0];
const LOCATION_KEY = "grabitLocation";

function LocationPicker() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const reverseTimerRef = useRef(null);
  const mapInitializedRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [address, setAddress] = useState("");
  const [locationName, setLocationName] = useState("Select Location");

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Restore saved location
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCATION_KEY);

      if (saved) {
        const location = JSON.parse(saved);

        const lat = Number(location.latitude);
        const lng = Number(location.longitude);

        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setPosition([lat, lng]);
          setAddress(location.address || "");
          setLocationName(
            location.address?.split(",")[0] || "Selected Location",
          );
        }
      }
    } catch (err) {
      console.error("Location restore error:", err);
    }
  }, []);

  // Reverse geocoding using Mappls
  const getAddress = async (lat, lng) => {
    const apiKey = import.meta.env.VITE_MAPPLS_API_KEY;

    if (!apiKey) {
      setError("Mappls API key is missing.");
      return null;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `https://search.mappls.com/search/address/rev-geocode?lat=${lat}&lng=${lng}&access_token=${apiKey}`,
      );

      if (!response.ok) {
        throw new Error(`Mappls error: ${response.status}`);
      }

      const data = await response.json();

      const result = data.results?.[0];

      const formattedAddress =
        result?.formatted_address || result?.formattedAddress;

      if (!formattedAddress) {
        throw new Error("Address not found.");
      }

      setAddress(formattedAddress);

      return formattedAddress;
    } catch (err) {
      console.error("Mappls reverse geocoding error:", err);

      setError("Unable to find the address. Please move the pin or try again.");

      setAddress("");

      return null;
    } finally {
      setLoading(false);
    }
  };

  // Initialize Mappls map
  // Initialize Mappls map
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let initTimer;
    let resizeTimer;

    const initializeMap = () => {
      if (cancelled) return;

      const container = mapContainerRef.current;
      const Mappls = window.mappls;

      // Wait until both the Dialog container and Mappls SDK are ready
      if (!container || !Mappls?.Map) {
        initTimer = setTimeout(initializeMap, 300);
        return;
      }

      try {
        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }

        const initialPosition = position || DEFAULT_POSITION;

        console.log("Initializing Grabit Mappls...");
        console.log("Map container:", container);
        console.log("Container dimensions:", {
          width: container.clientWidth,
          height: container.clientHeight,
        });

        const newMap = new Mappls.Map(container.id, {
          center: {
            lat: initialPosition[0],
            lng: initialPosition[1],
          },
          zoom: position ? 17 : 12,
          zoomControl: true,
          location: false,
        });

        mapRef.current = newMap;
        window.grabitMap = newMap;

        console.log("Map instance created:", newMap);

        newMap.addListener("load", () => {
          if (cancelled) return;

          console.log("Grabit Mappls map loaded successfully!");

          mapInitializedRef.current = true;

          const center = newMap.getCenter();

          if (center) {
            const lat = center.lat;
            const lng = center.lng;

            setPosition([lat, lng]);

            if (!address) {
              getAddress(lat, lng);
            }
          }

          resizeTimer = setTimeout(() => {
            if (mapRef.current?.resize) {
              mapRef.current.resize();
            }
          }, 300);
        });

        newMap.addListener("moveend", () => {
          if (cancelled) return;

          const center = newMap.getCenter();

          if (!center) return;

          const lat = center.lat;
          const lng = center.lng;

          setPosition([lat, lng]);
          setAddress("");

          clearTimeout(reverseTimerRef.current);

          reverseTimerRef.current = setTimeout(() => {
            getAddress(lat, lng);
          }, 700);
        });
      } catch (err) {
        console.error("Map initialization error:", err);
        setError("Unable to initialize Mappls map.");
      }
    };

    // Allow MUI Dialog to begin its opening transition
    initTimer = setTimeout(initializeMap, 400);

    return () => {
      cancelled = true;

      clearTimeout(initTimer);
      clearTimeout(resizeTimer);
      clearTimeout(reverseTimerRef.current);

      mapInitializedRef.current = false;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      delete window.grabitMap;
    };
  }, [open]);

  // Detect current GPS location
  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }

    setLoading(true);
    setError("");

    navigator.geolocation.getCurrentPosition(
      async (result) => {
        const lat = result.coords.latitude;
        const lng = result.coords.longitude;

        setPosition([lat, lng]);

        if (mapRef.current) {
          mapRef.current.flyTo({
            center: [lng, lat],
            zoom: 18,
          });
        }

        await getAddress(lat, lng);
      },

      (err) => {
        console.error("GPS error:", err);

        setLoading(false);

        setError(
          err.code === 1
            ? "Please allow location permission."
            : "Unable to detect your location. Please try again.",
        );
      },

      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 60000,
      },
    );
  };

  // Search location using Mappls Search plugin
  // Search location using Mappls Search + Place Details API
  const searchLocation = () => {
    if (!search.trim()) return;

    if (!mapRef.current) {
      setError("Map is not ready yet.");
      return;
    }

    if (!window.mappls?.search) {
      setError("Mappls Search plugin is not loaded.");
      return;
    }

    const options = {
      location: position || DEFAULT_POSITION,
      region: "IND",
      hyperLocal: true,
      height: 300,
    };

    setLoading(true);
    setError("");

    const callback = async (data) => {
      try {
        console.log("Mappls search response:", data);

        const results = Array.isArray(data)
          ? data
          : data?.suggestedLocations ||
            data?.results ||
            data?.data ||
            (data ? [data] : []);

        const result = results[0];

        if (!result) {
          setError("Location not found. Try another search.");
          setLoading(false);
          return;
        }

        console.log("Selected search result:", result);
        console.log("Available fields:", Object.keys(result));

        let lat = Number(result.latitude ?? result.lat ?? result.placeLat);

        let lng = Number(result.longitude ?? result.lng ?? result.placeLon);

        // If search result has no coordinates, resolve its eLoc
        if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && result.eLoc) {
          const apiKey = import.meta.env.VITE_MAPPLS_API_KEY;

          const response = await fetch(
            `https://place.mappls.com/O2O/entity/place-details/${encodeURIComponent(
              result.eLoc,
            )}?access_token=${apiKey}`,
          );

          if (!response.ok) {
            throw new Error(`Place Details API error: ${response.status}`);
          }

          const details = await response.json();

          console.log("Mappls Place Details response:", details);

          lat = Number(details.latitude);
          lng = Number(details.longitude);
        }

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          throw new Error(
            "Coordinates unavailable for this place. Check Location Coordinates access in Mappls Console.",
          );
        }

        // Update selected location
        setPosition([lat, lng]);
        setAddress("");

        // Move map to selected search result
        mapRef.current.flyTo({
          center: [lng, lat],
          zoom: 17,
        });

        // Convert coordinates into a complete address
        await getAddress(lat, lng);
      } catch (err) {
        console.error("Location search error:", err);

        setError(
          err.message || "Unable to locate this place. Please try again.",
        );
      } finally {
        setLoading(false);
      }
    };

    try {
      new window.mappls.search(search.trim(), options, callback);
    } catch (err) {
      console.error("Mappls search initialization error:", err);
      setLoading(false);
      setError("Unable to search this location.");
    }
  };

  // Confirm selected location
  const confirmLocation = () => {
    if (!position || !address || loading) return;

    const selectedLocation = {
      latitude: position[0],
      longitude: position[1],
      address,
    };

    localStorage.setItem(LOCATION_KEY, JSON.stringify(selectedLocation));

    setLocationName(address.split(",")[0] || "Selected Location");

    setOpen(false);

    window.dispatchEvent(
      new CustomEvent("grabitLocationChanged", {
        detail: selectedLocation,
      }),
    );
  };

  return (
    <>
      {/* Header Location */}
      <Box
        onClick={() => setOpen(true)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          cursor: "pointer",
          minWidth: 0,
        }}
      >
        <LocationOnRoundedIcon
          sx={{
            fontSize: 23,
            color: "#FF4FA3",
            flexShrink: 0,
          }}
        />

        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{
              fontSize: 10,
              color: "#8A8A8A",
              fontWeight: 500,
              lineHeight: 1.2,
            }}
          >
            Deliver to
          </Typography>

          <Typography
            sx={{
              fontSize: 13,
              fontWeight: 700,
              color: "#171717",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: 150,
            }}
          >
            {locationName}
          </Typography>
        </Box>
      </Box>

      {/* Location Dialog */}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="sm"
        PaperProps={{
          sx: {
            borderRadius: 4,
            overflow: "hidden",
            m: 2,
          },
        }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            px: 2.5,
            py: 2,
          }}
        >
          <Box>
            <Typography fontSize={18} fontWeight={800}>
              Select Delivery Location
            </Typography>

            <Typography fontSize={12} color="text.secondary">
              Find your exact delivery address
            </Typography>
          </Box>

          <IconButton onClick={() => setOpen(false)}>
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>

        <Divider />

        <DialogContent sx={{ p: 2.5 }}>
          {/* Search */}
          <TextField
            fullWidth
            size="small"
            placeholder="Search area, street or landmark"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                searchLocation();
              }
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon sx={{ color: "#FF4FA3" }} />
                </InputAdornment>
              ),
            }}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: 2.5,
                bgcolor: "#FAFAFC",
              },
            }}
          />

          <Button
            fullWidth
            variant="outlined"
            startIcon={<SearchRoundedIcon />}
            onClick={searchLocation}
            disabled={loading || !search.trim()}
            sx={{
              mt: 1,
              borderRadius: 2.5,
              borderColor: "#FF4FA3",
              color: "#FF4FA3",
              textTransform: "none",
              fontWeight: 700,
            }}
          >
            Search Location
          </Button>

          {/* Current Location */}
          <Button
            fullWidth
            variant="outlined"
            startIcon={<MyLocationRoundedIcon />}
            onClick={detectLocation}
            disabled={loading}
            sx={{
              mt: 1.5,
              mb: 2,
              py: 1.1,
              borderRadius: 2.5,
              borderColor: "#FF4FA3",
              color: "#FF4FA3",
              fontWeight: 700,
              textTransform: "none",
              "&:hover": {
                bgcolor: "#FFF3F8",
                borderColor: "#E83C8D",
              },
            }}
          >
            Use My Current Location
          </Button>

          {/* Map */}
          <Box
            sx={{
              height: { xs: 280, sm: 340 },
              width: "100%",
              borderRadius: 3,
              overflow: "hidden",
              position: "relative",
              border: "1px solid #EEEEEE",
              zIndex: 0,
              bgcolor: "#F5F5F5",
            }}
          >
            <Box
              id="grabit-map"
              ref={mapContainerRef}
              sx={{
                height: "100%",
                width: "100%",
              }}
            />

            {/* Fixed Centre Pin */}
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -100%)",
                zIndex: 5,
                pointerEvents: "none",
                color: "#FF4FA3",
                filter: "drop-shadow(0px 3px 3px rgba(0,0,0,0.35))",
              }}
            >
              <LocationOnRoundedIcon
                sx={{
                  fontSize: 42,
                }}
              />
            </Box>

            {/* Map Instruction */}
            <Box
              sx={{
                position: "absolute",
                bottom: 10,
                left: 0,
                right: 0,
                textAlign: "center",
                zIndex: 5,
                pointerEvents: "none",
              }}
            >
              <Typography
                sx={{
                  display: "inline-block",
                  bgcolor: "#FFFFFF",
                  px: 1.5,
                  py: 0.5,
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  boxShadow: 2,
                }}
              >
                Move map to adjust delivery pin
              </Typography>
            </Box>
          </Box>

          {/* Loading */}
          {loading && (
            <Stack
              direction="row"
              alignItems="center"
              spacing={1}
              sx={{ mt: 1.5 }}
            >
              <CircularProgress size={17} sx={{ color: "#FF4FA3" }} />

              <Typography fontSize={12} color="text.secondary">
                Finding your location...
              </Typography>
            </Stack>
          )}

          {/* Error */}
          {error && (
            <Typography color="error" fontSize={12} sx={{ mt: 1.5 }}>
              {error}
            </Typography>
          )}

          {/* Selected Address */}
          <Box
            sx={{
              display: "flex",
              gap: 1.5,
              alignItems: "flex-start",
              p: 2,
              mt: 2,
              bgcolor: "#FFF3F8",
              borderRadius: 3,
            }}
          >
            <HomeRoundedIcon
              sx={{
                color: "#FF4FA3",
                fontSize: 23,
              }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography fontSize={13} fontWeight={700}>
                Delivery Address
              </Typography>

              <Typography
                fontSize={12}
                color="text.secondary"
                sx={{
                  mt: 0.5,
                  overflowWrap: "anywhere",
                }}
              >
                {address || "Detect your location or move the map pin."}
              </Typography>
            </Box>
          </Box>

          {/* Coordinates */}
          {position && (
            <Typography fontSize={10} color="text.secondary" sx={{ mt: 1 }}>
              Latitude: {position[0].toFixed(6)} | Longitude:{" "}
              {position[1].toFixed(6)}
            </Typography>
          )}
        </DialogContent>

        <Divider />

        <DialogActions sx={{ p: 2.5 }}>
          <Button
            fullWidth
            variant="contained"
            disabled={!position || !address || loading}
            onClick={confirmLocation}
            sx={{
              py: 1.3,
              borderRadius: 2.5,
              bgcolor: "#FF4FA3",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: 14,
              textTransform: "none",
              boxShadow: "none",
              "&:hover": {
                bgcolor: "#E83C8D",
                boxShadow: "none",
              },
              "&.Mui-disabled": {
                bgcolor: "#F5B6D2",
                color: "#FFFFFF",
              },
            }}
          >
            Confirm Location
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default LocationPicker;

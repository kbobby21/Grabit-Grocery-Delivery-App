import { useState, useEffect } from "react";
import { Box, IconButton } from "@mui/material";
import { ChevronLeft, ChevronRight } from "@mui/icons-material";

import banners from "../../constants/banners";

function BannerSlider() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 4000);

    return () => clearInterval(interval);
  }, []);
  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % banners.length);
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  return (
    <Box sx={{ width: "100%", position: "relative", overflow: "hidden" }}>
      {/* Banner Images */}
      <Box
        sx={{
          display: "flex",
          transform: `translateX(-${activeIndex * 100}%)`,
          transition: "transform 0.7s ease-in-out",
        }}
      >
        {banners.map((banner) => (
          <Box
            key={banner.id}
            component="img"
            src={banner.image}
            alt={banner.title}
            sx={{
              width: "100%",
              minWidth: "100%",
              height: {
                xs: 100,
                sm: 140,
                md: 200,
                lg: 300,
              },
              objectFit: "fill",
              display: "block",
            }}
          />
        ))}
      </Box>

      {/* Previous Button */}
      <IconButton
        onClick={handlePrev}
        sx={{
          position: "absolute",
          left: 10,
          top: "50%",
          transform: "translateY(-50%)",
          bgcolor: "rgba(255,255,255,0.85)",
          color: "#FF1493",
          "&:hover": { bgcolor: "#fff" },
        }}
      >
        <ChevronLeft />
      </IconButton>

      {/* Next Button */}
      <IconButton
        onClick={handleNext}
        sx={{
          position: "absolute",
          right: 10,
          top: "50%",
          transform: "translateY(-50%)",
          bgcolor: "rgba(255,255,255,0.85)",
          color: "#FF1493",
          "&:hover": { bgcolor: "#fff" },
        }}
      >
        <ChevronRight />
      </IconButton>

      {/* Dots */}
      <Box
        sx={{
          position: "absolute",
          bottom: 8,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          gap: 1,
        }}
      >
        {banners.map((banner, index) => (
          <Box
            key={banner.id}
            onClick={() => setActiveIndex(index)}
            sx={{
              width: activeIndex === index ? 22 : 8,
              height: 8,
              borderRadius: 5,
              bgcolor: activeIndex === index ? "#FF1493" : "#fff",
              cursor: "pointer",
              transition: "all 0.3s ease",
            }}
          />
        ))}
      </Box>
    </Box>
  );
}

export default BannerSlider;

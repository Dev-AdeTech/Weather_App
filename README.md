# Weather App

A lightweight weather dashboard built with HTML, CSS, and JavaScript.

## Student Details.
Jacob Oderinde Aderele \
**ID:** ALT/SOE/BAR/026/0114

## Overview

This app lets users search for any city and view:
- current weather conditions
- humidity, wind speed, and UV risk level
- a 5-day forecast
- animated weather icons
- temperature unit toggle between Celsius and Fahrenheit
- local search history quick-access buttons

It uses free Open-Meteo APIs for geocoding and weather data, with no API key required.

## Features

- Search weather by city name
- Auto-detect user location on page load via browser geolocation
- Fallback default city: Lagos
- Responsive layout for desktop and mobile
- Unit toggle button for °C / °F
- Persistent search history stored in `localStorage`
- Error handling for invalid city names and network failures


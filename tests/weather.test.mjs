// Run with: node --test tests/weather.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { weatherLabel, forecastUrl, hourlyForDay, hourlySummary, chartAxes, hourTicks, linePoints, barRects } from "../js/lib/weather.js";

test("each WMO weather code maps to a label", () => {
  assert.equal(weatherLabel(0).text, "Clear");
  assert.equal(weatherLabel(2).text, "Partly cloudy");
  assert.equal(weatherLabel(48).text, "Fog");
  assert.equal(weatherLabel(63).text, "Rain");
  assert.equal(weatherLabel(75).text, "Snow");
  assert.equal(weatherLabel(81).text, "Showers");
  assert.equal(weatherLabel(86).text, "Snow showers");
  assert.equal(weatherLabel(96).text, "Thunderstorm");
  assert.deepEqual(weatherLabel(999), { icon: "•", text: "Unknown" });
});

test("the forecast request asks for Fahrenheit, mph and inches for the trip's dates", () => {
  const url = new URL(forecastUrl({
    latitude: 42.8, longitude: 140.7, timeZone: "Asia/Tokyo", startDate: "2027-02-04", endDate: "2027-02-12",
  }));
  assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
  assert.equal(url.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(url.searchParams.get("wind_speed_unit"), "mph");
  assert.equal(url.searchParams.get("precipitation_unit"), "inch");
  assert.equal(url.searchParams.get("start_date"), "2027-02-04");
  assert.equal(url.searchParams.get("end_date"), "2027-02-12");
});

const hourly = {
  time: ["2027-02-10T09:00", "2027-02-10T10:00", "2027-02-11T09:00"],
  temperature_2m: [20, 25, 10],
  precipitation: [0, 0.5, 0.25],
  wind_speed_10m: [5, 12, 3],
};

test("hourly rows are picked for one day, with their hour", () => {
  const rows = hourlyForDay(hourly, "2027-02-10");
  assert.equal(rows.length, 2);
  assert.equal(rows[1].hour, "10:00");
  assert.deepEqual(hourlyForDay(null, "2027-02-10"), []);
  assert.deepEqual(hourlyForDay(hourly, ""), []);
});

test("the hourly summary gives a readable range for each chart", () => {
  const rows = hourlyForDay(hourly, "2027-02-10");
  assert.deepEqual(hourlySummary(rows), {
    temp: "20° to 25°F",
    wind: "5 to 12 mph",
    precip: "0.50 in total",
  });
  assert.equal(hourlySummary([]), null);
  assert.equal(hourlySummary([{ temp: 1, wind: 1, precip: 0 }]).precip, "No precipitation");
});

test("the side axis labels run from the top of each chart to its bottom", () => {
  const rows = [
    { temp: 10, wind: 4, precip: 0 },
    { temp: 20, wind: 12, precip: 0 },
  ];
  assert.deepEqual(chartAxes(rows), { temp: ["20°", "15°", "10°"], wind: ["12", "8", "4"], precip: ["", "", "0"] });
  const wet = [{ temp: 10.6, wind: 1, precip: 0.5 }];
  assert.deepEqual(chartAxes(wet).temp, ["11°", "11°", "11°"]);
  assert.deepEqual(chartAxes(wet).precip, ["0.50", "0.25", "0.00"]);
  assert.equal(chartAxes([]), null);
});

test("hour labels fall every six hours, and the last hour is never labelled", () => {
  const day = Array.from({ length: 24 }, (_, i) => ({ hour: String(i).padStart(2, "0") + ":00" }));
  const ticks = hourTicks(day);
  assert.deepEqual(ticks.map((t) => t.hour), ["00:00", "06:00", "12:00", "18:00"]);
  assert.ok(Math.abs(ticks[1].left - (6 / 23) * 100) < 1e-9);
  assert.deepEqual(hourTicks([{ hour: "00:00" }]), []);
  assert.deepEqual(hourTicks([{ hour: "00:00" }, { hour: "06:00" }]), [{ hour: "00:00", left: 0 }]);
});

test("a line's points run across the box, lowest value at the bottom", () => {
  assert.equal(linePoints([0, 10], 100, 100), "0.0,96.0 100.0,4.0");
  assert.equal(linePoints([], 100, 100), "");
});

test("a flat or single-value line sits mid-height, as the comment says", () => {
  assert.equal(linePoints([5, 5], 100, 100), "0.0,50.0 100.0,50.0");
  assert.equal(linePoints([5], 100, 100), "0.0,50.0");
});

test("bars are scaled to the largest value, and zero bars are kept", () => {
  assert.deepEqual(barRects([2, 4], 10, 10), [
    { x: "1.0", y: "5.0", w: "3.0", h: "5.0" },
    { x: "6.0", y: "0.0", w: "3.0", h: "10.0" },
  ]);
  assert.deepEqual(barRects([0, 0], 10, 10)[0], { x: "1.0", y: "10.0", w: "3.0", h: "0.0" });
  assert.deepEqual(barRects([], 10, 10), []);
});

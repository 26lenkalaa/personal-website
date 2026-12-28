// Draws a row of reeds swaying in the wind. One of them is blue.

const canvas = document.querySelector("canvas");
const pen = canvas.getContext("2d");

// true if the visitor asked their device for less motion
const stayStill = window.matchMedia("(prefers-reduced-motion: reduce)");

const reeds = [];
for (let i = 0; i < 45; i++) {
  const gray = 50 + Math.random() * 130;
  reeds.push({
    x: i * 29,
    height: 120 + Math.random() * 180,
    color: `rgb(${gray}, ${gray}, ${gray})`,
  });
}
reeds.push({ x: 420, height: 350, color: "#4d97ff" });

function drawReed(reed, time) {
  const wind = Math.sin(time / 1500 - reed.x / 200);
  const bend = reed.height * (0.2 + 0.07 * wind);

  // how far along the reed: 0 is the ground, 1 is the tip
  const xAt = (t) => reed.x + bend * t * t;
  const yAt = (t) => canvas.height - reed.height * t;

  pen.strokeStyle = reed.color;
  pen.beginPath();

  // the stem
  pen.moveTo(xAt(0), yAt(0));
  for (let t = 0; t <= 1; t += 0.1) {
    pen.lineTo(xAt(t), yAt(t));
  }

  // the feathery top
  for (let t = 0.65; t <= 1; t += 0.04) {
    const length = reed.height * 0.13 * (1.4 - t);
    pen.moveTo(xAt(t), yAt(t));
    pen.lineTo(xAt(t) + length, yAt(t) - length);
    pen.moveTo(xAt(t), yAt(t));
    pen.lineTo(xAt(t) - length / 4, yAt(t) - length);
  }

  pen.stroke();
}

function draw(time) {
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.lineWidth = 2;
  for (const reed of reeds) {
    drawReed(reed, time);
  }
  if (!stayStill.matches) {
    requestAnimationFrame(draw);
  }
}

draw(0);

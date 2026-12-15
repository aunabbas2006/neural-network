# Neural Network Playground

An interactive playground for building and training small neural networks in the browser and watching them learn in real time.

The neural network is written from scratch in **plain Java**, with no ML libraries. A **React + TypeScript** frontend draws the network, its decision boundary and its training metrics, all in one screen.

## Features

- **Live training:** play, pause or single-step training while the decision boundary, per-neuron heatmaps and loss curve update as it learns.
- **Editable architecture:** add or remove hidden layers and neurons, and click any weight or bias to edit it by hand.
- **Problems and datasets:**
  - Classification: Circle, XOR and Gaussian.
  - Regression: Plane and Multi-Gaussian.
  - Data Studio: paint your own dataset with the mouse.
- **Input features:** X₁, X₂, X₁² and X₂².
- **Hyper-parameters:**
  - learning rate;
  - activation: tanh, ReLU, sigmoid or linear;
  - L1/L2 regularisation and its rate;
  - batch size, train/test split and noise;
  - auto-stop.
- **Metrics:** accuracy, precision, recall, F1 and a confusion matrix, for both the test and train sets.
- **Tuning lab:** a grid search over learning rate × activation × architecture, with the results ranked on a leaderboard by test loss.
- **Runs:** every finished run is archived, so you can overlay and compare loss curves.
- **Checkpoints:** save and restore model weights, and import or export models.

## How it works

```
React UI (Vite, :5173)  ──HTTP/JSON──▶  Java backend (:8080)
  draws network, heatmaps,                 sessions, datasets,
  charts, controls                         MLP + SGD training
```

- **Network:** a multi-layer perceptron built from `Node` and `Link` objects. It runs a forward pass, then backpropagation with mini-batch SGD.
- **Loss:** squared error.
- **Output layer:** tanh for classification, linear for regression.
- **Regularisation:** L1 or L2 is applied per link. Under L1, a weight that reaches zero marks its link as dead.
- **Sessions:** each browser tab gets its own backend session holding its dataset and network. The frontend calls REST endpoints under `/api/sessions/{id}/...`:
  - `configure`, `build-network`, `regenerate-data`, `custom-data`;
  - `train`, `state`, `boundary`, `predict`;
  - `weight`, `bias`, `params`.

## Project structure

```
backend/      Java 11+ backend (no dependencies)
  src/main/java/com/playground/
    nn/          Node, Link, NeuralNetwork, activations, regularisation, loss
    data/        datasets and input-feature transforms
    api/         HTTP server, sessions, request handlers
frontend/     React 18 + TypeScript + Tailwind + Vite UI
playground/   original TensorFlow Playground source, kept for reference
```

## Getting started

### Requirements

- Java 11 or newer (JDK, for `javac`)
- Node.js 18 or newer

### 1. Start the backend

```bash
cd backend
./run.sh          # Windows: run.bat
```

The first run compiles the sources into `backend/out/`. The server listens on **http://localhost:8080**.

To use a different port, pass `--port=8091` or set the `PORT` environment variable.

### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` to the backend.

If the backend runs on a different port, set `VITE_BACKEND_URL` before starting the frontend:

```bash
VITE_BACKEND_URL=http://localhost:8091 npm run dev      # macOS / Linux
$env:VITE_BACKEND_URL="http://localhost:8091"; npm run dev   # PowerShell
```

The status dot in the top-right corner of the page turns green when the frontend can reach the backend.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause training |
| S | Single step |
| R | Reset network weights |
| G | Regenerate data |
| C | Save checkpoint |
| D | Draw your own data |
| 1 – 4 | Switch Metrics / Tuning / Runs / Checkpoints tab |
| ? | Toggle shortcut help |
| Esc | Close dialogs |

## Credits

Inspired by Google's [TensorFlow Playground](https://github.com/tensorflow/playground), which is licensed under Apache 2.0. Its original source is kept in `playground/`.

# Prime Motion Dashboard Design System

This document outlines the core color palettes, UI styling tokens, and chart visualization color maps to ensure visual consistency across all pages of the application.

---

## 1. Core Brand Colors

These are the primary colors used for layout elements, backgrounds, typography, and borders.

| Variable Name | Hex Code | Visual Sample | Application / Usage |
| :--- | :--- | :--- | :--- |
| `brand-primary` | `#003399` | 🟦 | Core brand color: buttons, active tab states, primary headers. |
| `brand-blackberry` | `#2C2A4A` | ⬛ | Dark typography, headings, primary tables. |
| `brand-purple` | `#9079D6` | 🟪 | Secondary highlights, focus borders, secondary series. |
| `brand-lavender` | `#DABFFF` | 🟪 | Accent badges, soft container backgrounds. |
| `brand-surface` | `#F8F7FC` | ⬜ | Main canvas background, secondary panel bg. |
| `brand-border` | `#E8E3F2` | ⬜ | Grid lines, table borders, panel separators. |

---

## 2. Default Chart Color Palette (Option A: Alternating Contrast)

To maximize clarity and contrast in data visualization, **all multi-series charts** (bar, line, pie, and doughnut) must default to the following color sequence. Adjacent segments alternate in hue and brightness to prevent colors from blending.

| Sequence | Hex Code | Visual Sample | Color Name | Contrast Role |
| :--- | :--- | :--- | :--- | :--- |
| **1st Series** | `#003399` | 🟦 | Royal Blue | Dark Blue Anchor |
| **2nd Series** | `#3BB5FF` | 🟦 | Sky Blue | Vibrant Light Blue |
| **3rd Series** | `#9079D6` | 🟪 | Muted Purple | Medium Purple |
| **4th Series** | `#DABFFF` | 🟪 | Soft Lavender | Very Light Purple |
| **5th Series** | `#2970FF` | 🟦 | Electric Blue | Vibrant Cobalt Blue |
| **6th Series** | `#BFBFBF` | ⬜ | Light Gray | Neutral / Unassigned |

---

## 3. Qualitative Mappings

For specific data models, we map Option A colors to ensure consistency:

### A. Client Mix (Two-Tone)
* **Existing Clients:** `#003399` (Royal Blue)
* **New Clients:** `#3BB5FF` (Sky Blue)

### B. Referral & Lead Sources
* **Referrals:** `#003399` (Royal Blue)
* **Walk-ins:** `#2970FF` (Electric Blue)
* **Marketing:** `#3BB5FF` (Sky Blue)
* **Social Media:** `#9079D6` (Muted Purple)
* **Patients:** `#DABFFF` (Soft Lavender)
* **Other:** `#BFBFBF` (Light Gray)

### C. Age Groups
* **0-29:** `#003399`
* **30-59:** `#2970FF`
* **60-74:** `#9079D6`
* **75+:** `#DABFFF`
* **Unknown / Other:** `#BFBFBF`

---
name: "CareConnect — Calming Family Care"
description: "Accessible, calming blue-and-white mobile-first design system built for both young caregivers and elderly family members."
---

## Overview

CareConnect is a warm, trustworthy family care and voice reminder application designed for intergenerational ease of use. Both young caregivers scheduling reminders and elderly family members receiving voice calls need effortless legibility, unmistakable touch targets, and a calm, reassuring visual atmosphere.

The system blends **Modern Minimalism** with **Tactile Accessibility**: crisp white cards (`#FFFFFF`) float gently over a soft sky-tinted canvas (`#FAF8FF` / `#F2F3FD`), anchored by a calming, high-contrast Care Blue (`#004DB0` and `#1A65D8`). Generous rounded corners, clear iconography, and spacious layouts eliminate visual clutter while keeping primary actions obvious at a glance.

## Colors

The palette centers on a reassuring **Care Blue** primary that communicates trust, clarity, and calm, paired with crisp white card surfaces and soft cool-tinted backgrounds. Semantic status colors (`success`, `warning`, `error`) are reserved strictly for reminder states (Completed, Upcoming/Paused, Missed) and voice call actions (Accept, Decline).

- **Primary:** Anchors primary actions, active navigation states, and brand identity.
- **Secondary:** Supports calm informational badges, secondary buttons, and gentle accents.
- **Surface Hierarchy:** Crisp white (`surface-container-lowest`) cards sit atop a soft sky-tinted `surface` (`#FAF8FF`) so content groups separate naturally without heavy borders.
- **Status & Call Actions:** High-contrast green (`success` / `call-accept`) and red (`error` / `call-decline`) are reserved for clear status feedback and unmistakable call controls.

```yaml
colors:
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  call-accept: "#16A34A"
  on-call-accept: "#272727"
  call-decline: "#DC2626"
  on-call-decline: "#FFFFFF"
  light:
    primary: "#004DB0"
    on-primary: "#FFFFFF"
    primary-container: "#1A65D8"
    on-primary-container: "#FFFFFF"
    secondary: "#4A5E8A"
    on-secondary: "#FFFFFF"
    secondary-container: "#D9E2FF"
    on-secondary-container: "#1A2F59"
    tertiary: "#8D3800"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFDBCC"
    on-tertiary-container: "#561F00"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#191B22"
    surface: "#FAF8FF"
    surface-dim: "#D8D9E3"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FD"
    surface-container: "#ECEDF7"
    surface-container-high: "#E7E7F2"
    surface-container-highest: "#E1E2EC"
    on-surface: "#191B22"
    surface-variant: "#DEE2F2"
    on-surface-variant: "#424753"
    outline: "#727785"
    outline-variant: "#C2C6D6"
    inverse-surface: "#2E3038"
    inverse-on-surface: "#EFF0FA"
    inverse-primary: "#AFC6FF"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#AFC6FF"
    on-primary: "#002D6D"
    primary-container: "#1A65D8"
    on-primary-container: "#E6EBFF"
    secondary: "#B2C6F9"
    on-secondary: "#1A2F59"
    secondary-container: "#324671"
    on-secondary-container: "#D9E2FF"
    tertiary: "#FFB694"
    on-tertiary: "#561F00"
    tertiary-container: "#B44900"
    on-tertiary-container: "#FFE7DD"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#11131A"
    on-background: "#E1E2EC"
    surface: "#11131A"
    surface-dim: "#11131A"
    surface-bright: "#373941"
    surface-container-lowest: "#0B0E15"
    surface-container-low: "#191B22"
    surface-container: "#1D1F27"
    surface-container-high: "#272A31"
    surface-container-highest: "#32353C"
    on-surface: "#E1E2EC"
    surface-variant: "#424753"
    on-surface-variant: "#C2C6D6"
    outline: "#8C909F"
    outline-variant: "#424753"
    inverse-surface: "#E1E2EC"
    inverse-on-surface: "#2E3038"
    inverse-primary: "#0059C8"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

Typography prioritizes effortless readability for elderly users and quick scanning for busy family caregivers. **Wix Madefor Display** gives headings a warm, approachable geometric clarity, while **Lato** provides open counters and unmistakable letterforms for all body copy, form labels, and spoken reminder transcripts. **Spline Sans Mono** is used for OTP digits, timestamps, and phone numbers with `tabular-nums`.

Minimum body text is `15px`–`16px` on mobile, and primary call/action labels are bold and generously sized.

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 34px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Wix Madefor Display"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Lato"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Lato"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0.15px
  label-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-lg:
    fontFamily: "Spline Sans Mono"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 1px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.25px
```

## Layout & Spacing

CareConnect is **mobile-first** (`390px` viewport), built on a single-column fluid grid with `20px` horizontal page margins and a strict `4px` / `8px` spacing rhythm. Interactive touch targets (buttons, list rows, category chips, call controls) maintain a minimum height of `48px` (`56px` for primary actions and `72px` for incoming call buttons) so elderly users can tap comfortably without precision strain.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 28px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** paired with **soft ambient shadows**:
- Primary cards use crisp white (`surface-container-lowest`) over the cool-tinted `surface` (`#FAF8FF`) with a gentle diffused shadow (`shadow-sm` / `shadow-md`) and a subtle `1px` `outline-variant` border at low opacity where needed for elderly visual clarity.
- Active call and splash screens use rich Care Blue surfaces (`primary` / `primary-container`) with high-contrast white typography and soft glowing ring halos.
- Sticky top headers and bottom navigation bars use solid white (`surface-container-lowest`) with a crisp top/bottom `outline-variant` hairline so content never bleeds through.

## Shapes

All containers, cards, inputs, and buttons use generous, friendly corner radii that feel approachable and soft:
- Primary buttons and form inputs use `16px` (`md`) or `9999px` (`full`) pill shapes.
- Dashboard cards and reminder items use `20px` (`lg`) corners.
- Badges, category chips, and status pills use `full` (`9999px`) or `12px` (`DEFAULT`) corners.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Motion is gentle, reassuring, and purposeful. Interactive button presses respond immediately (`100ms`), while screen transitions and incoming call rings use smooth, unhurried curves. All animations respect `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  voice-pulse:
    duration: 1400ms
    delay: 0ms
    timingFunction: ease-in-out
```

## Voice & Content Strategy

- **Tone of voice:** Warm, reassuring, clear, and respectful—never clinical or robotic. Example: *"Good morning, Priya. Arjun's blood pressure medicine is scheduled for 9:00 AM."*
- **Capitalisation:** Sentence case for body copy, helper text, and reminder messages; Title Case for screen titles, primary navigation labels, and primary action buttons (`Save Reminder`, `Add Family Member`, `End Call`).
- **Button & action labels:** Direct verb phrases (`Save Reminder`, `Accept`, `Decline`, `End Call`, `Reschedule`, `Verify & Continue`).
- **Time & numbers:** 12-hour clock with AM/PM (`8:30 AM`, `7:00 PM`), clear day labels (`Today`, `Tomorrow`, `Daily`), and formatted mobile numbers (`+91 98401 23456`) using `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`

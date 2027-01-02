export const HEIGHT_UNITS = [
  { value: "ft", label: "Feet" },
  { value: "in", label: "Inches" },
  { value: "cm", label: "Centimeters (cm)" },
  { value: "m", label: "Meters (m)" },
];

export const WEIGHT_UNITS = [
  { value: "kg", label: "Kilograms (kg)" },
  { value: "lbs", label: "Pounds (lbs)" },
  { value: "g", label: "Grams (g)" },
];

export const MEASUREMENT_UNITS = [
  { value: "in", label: "Inches" },
  { value: "cm", label: "Centimeters (cm)" },
];

export const HEIGHT_TO_CM = {
  cm: 1,
  m: 100,
  ft: 30.48,
  in: 2.54,
};

export const WEIGHT_TO_KG = {
  kg: 1,
  lbs: 0.45359237,
  g: 0.001,
};

export const MEASUREMENT_TO_CM = {
  cm: 1,
  in: 2.54,
};

export const MEASUREMENT_FIELDS = ["waist", "neck", "hip", "chest", "arm", "thigh"];

const stripFloatNoise = (num, precision = 6) => {
  if (!Number.isFinite(num)) return null;
  return Number(num.toFixed(precision));
};

export const toCanonical = (displayValue, unit, factorMap, fallbackUnit) => {
  if (displayValue === "" || displayValue === null || displayValue === undefined) {
    return null;
  }
  const num = Number(displayValue);
  if (!Number.isFinite(num)) return null;
  const factor = factorMap[unit] ?? factorMap[fallbackUnit] ?? 1;
  return stripFloatNoise(num * factor, 6);
};

export const fromCanonical = (canonicalValue, unit, factorMap, fallbackUnit, decimals = 4) => {
  if (canonicalValue === "" || canonicalValue === null || canonicalValue === undefined) {
    return "";
  }
  const num = Number(canonicalValue);
  if (!Number.isFinite(num)) return "";
  const factor = factorMap[unit] ?? factorMap[fallbackUnit] ?? 1;
  const converted = num / factor;
  if (!Number.isFinite(converted)) return "";
  return String(Number(converted.toFixed(decimals)));
};

export const convertUnitValue = (
  currentDisplayValue,
  fromUnit,
  toUnit,
  factorMap,
  fallbackUnit,
  canonicalOverride = null,
  decimals = 4
) => {
  const canonical =
    canonicalOverride !== null && canonicalOverride !== undefined
      ? canonicalOverride
      : toCanonical(currentDisplayValue, fromUnit, factorMap, fallbackUnit);
  if (canonical === null) {
    return { display: "", canonical: null };
  }
  return {
    display: fromCanonical(canonical, toUnit, factorMap, fallbackUnit, decimals),
    canonical,
  };
};

export const formatDisplayNumber = (val, decimals = 2) => {
  if (val === "" || val === null || val === undefined) return "";
  const num = Number(val);
  if (!Number.isFinite(num)) return "";
  return String(Number(num.toFixed(decimals)));
};

export const calculateBMIResult = (heightCm, weightKg) => {
  const h = Number(heightCm);
  const w = Number(weightKg);
  if (!Number.isFinite(h) || !Number.isFinite(w) || h <= 0 || w <= 0) {
    return null;
  }
  const hM = h / 100;
  const raw = w / (hM * hM);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const bmi = raw.toFixed(1);
  const bmiVal = parseFloat(bmi);

  if (bmiVal < 18.5) {
    return {
      bmi,
      category: "Underweight",
      hint: "Below healthy weight",
      textColor: "text-blue-600",
      badgeBg: "bg-blue-100 text-blue-700",
      cardBg: "bg-blue-50/70",
    };
  }
  if (bmiVal < 25) {
    return {
      bmi,
      category: "Normal",
      hint: "Healthy weight range",
      textColor: "text-emerald-600",
      badgeBg: "bg-emerald-100 text-emerald-700",
      cardBg: "bg-emerald-50/70",
    };
  }
  if (bmiVal < 30) {
    return {
      bmi,
      category: "Overweight",
      hint: "Above healthy weight",
      textColor: "text-amber-600",
      badgeBg: "bg-amber-100 text-amber-700",
      cardBg: "bg-amber-50/70",
    };
  }
  return {
    bmi,
    category: "Obese",
    hint: "High health risk",
    textColor: "text-red-600",
    badgeBg: "bg-red-100 text-red-700",
    cardBg: "bg-red-50/70",
  };
};

export const calculateBodyFatResult = ({ gender, heightCm, waistCm, neckCm, hipCm }) => {
  const h = Number(heightCm);
  const waist = Number(waistCm);
  const neck = Number(neckCm);
  const hip = Number(hipCm);

  if (!gender || (gender !== "Male" && gender !== "Female")) {
    return {
      bodyFat: null,
      status: "",
      insufficient: true,
      message: "Insufficient measurements (requires Male or Female gender)",
    };
  }

  if (!Number.isFinite(h) || h <= 0 || !Number.isFinite(waist) || waist <= 0 || !Number.isFinite(neck) || neck <= 0) {
    return {
      bodyFat: null,
      status: "",
      insufficient: true,
      message:
        gender === "Female"
          ? "Insufficient measurements (need Height, Waist, Neck & Hip)"
          : "Insufficient measurements (need Height, Waist & Neck)",
    };
  }

  if (gender === "Female" && (!Number.isFinite(hip) || hip <= 0)) {
    return {
      bodyFat: null,
      status: "",
      insufficient: true,
      message: "Insufficient measurements (need Hip for Female)",
    };
  }

  let val = NaN;
  if (gender === "Male") {
    if (waist <= neck) {
      return {
        bodyFat: null,
        status: "",
        insufficient: true,
        message: "Insufficient measurements (Waist must exceed Neck)",
      };
    }
    val = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450;
  } else {
    if (waist + hip <= neck) {
      return {
        bodyFat: null,
        status: "",
        insufficient: true,
        message: "Insufficient measurements (Waist + Hip must exceed Neck)",
      };
    }
    val = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.22100 * Math.log10(h)) - 450;
  }

  if (!Number.isFinite(val) || val <= 0 || val >= 75) {
    return {
      bodyFat: null,
      status: "",
      insufficient: true,
      message: "Insufficient measurements",
    };
  }

  const bf = val.toFixed(1);
  const bfN = parseFloat(bf);
  let status = "";
  if (gender === "Male") {
    status = bfN < 6 ? "Essential Fat" : bfN < 14 ? "Athlete" : bfN < 18 ? "Fit" : bfN < 25 ? "Acceptable" : "Obese";
  } else {
    status = bfN < 14 ? "Essential Fat" : bfN < 21 ? "Athlete" : bfN < 25 ? "Fit" : bfN < 32 ? "Acceptable" : "Obese";
  }

  const badgeBg =
    status === "Athlete" || status === "Fit"
      ? "bg-emerald-100 text-emerald-700"
      : status === "Acceptable"
        ? "bg-amber-100 text-amber-700"
        : status === "Obese"
          ? "bg-red-100 text-red-700"
          : "bg-blue-100 text-blue-700";

  return {
    bodyFat: bf,
    status,
    badgeBg,
    insufficient: false,
    message: "",
  };
};

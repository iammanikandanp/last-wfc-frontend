import React, { useState, useEffect, useRef } from "react";
import CustomBaseUrl from "../hooks/CustomBaseUrl";
import toast, { Toaster } from "react-hot-toast";
import { useNavigate, useLocation } from "react-router-dom";
import { Upload, X, ArrowLeft, Check, User, CreditCard } from "lucide-react";
import AddPayment from "../pages/AddPayment";
import { toLocalDateStr, calculateAgeFromDOB, isFutureDob } from "../utils/dateUtils";
import {
  HEIGHT_UNITS,
  WEIGHT_UNITS,
  MEASUREMENT_UNITS,
  HEIGHT_TO_CM,
  WEIGHT_TO_KG,
  MEASUREMENT_TO_CM,
  MEASUREMENT_FIELDS,
  toCanonical,
  fromCanonical,
  convertUnitValue,
  calculateBMIResult,
  calculateBodyFatResult,
} from "../utils/measurementUtils";

// ── Reusable components ───────────────────────────────────────────────────────
const Input = ({ label, required = false, isTextArea, ...props }) => (
  <div className="mb-3">
    <label className="block mb-1.5 text-sm font-semibold text-gray-700">
      {label}{required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
    {isTextArea ? (
      <textarea className="w-full border-2 border-gray-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent transition resize-none text-sm" rows="3" {...props}/>
    ) : (
      <input className={`w-full border-2 border-gray-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent transition text-sm ${props.readOnly ? "bg-gray-100 text-gray-600 cursor-not-allowed focus:ring-0" : ""}`} {...props}/>
    )}
  </div>
);

const Select = ({ label, name, value, onChange, options, required = false }) => (
  <div className="mb-3">
    <label className="block mb-1.5 text-sm font-semibold text-gray-700">
      {label}{required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
    <select name={name} value={value} onChange={onChange}
      className="w-full border-2 border-gray-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-400 transition bg-white text-sm">
      <option value="" disabled hidden>Select…</option>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

const SplitUnitInput = ({
  label,
  name,
  value,
  onValueChange,
  unit,
  onUnitChange,
  unitOptions,
  placeholder,
  ariaUnitLabel,
}) => (
  <div className="mb-3">
    <label className="block mb-1.5 text-sm font-semibold text-gray-700">{label}</label>
    <div className="flex w-full bg-white border-2 border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-red-400 focus-within:border-transparent transition">
      <input
        type="number"
        step="any"
        min="0"
        name={name}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-w-0 flex-1 px-3 py-3 text-sm bg-white focus:outline-none"
      />
      <select
        aria-label={ariaUnitLabel || `${label} unit`}
        value={unit}
        onChange={(e) => onUnitChange(e.target.value)}
        className="flex-shrink-0 border-l border-gray-200 bg-gray-50 hover:bg-gray-100 px-2.5 sm:px-3 py-3 text-xs sm:text-sm font-semibold text-gray-700 focus:outline-none cursor-pointer transition"
      >
        {unitOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  </div>
);

// ── Image upload with preview — shows existing URL or new file preview ────────
const ImageUploadField = ({ label, name, onFileChange, preview, onRemove }) => (
  <div className="bg-white p-4 rounded-xl border-2 border-gray-200 hover:border-red-300 transition">
    <label className="block mb-2 text-sm font-semibold text-gray-700">{label}</label>
    {preview ? (
      <div className="relative">
        <img src={preview} alt={label} className="w-full h-40 object-cover rounded-lg mb-2"
          onError={e => e.target.style.display='none'} />
        <button type="button" onClick={() => onRemove(name)}
          className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-full hover:bg-red-600 transition shadow">
          <X size={13} />
        </button>
        <label className="block text-xs text-blue-600 hover:text-blue-700 cursor-pointer font-semibold text-center">
          Change Photo
          <input type="file" accept="image/*" className="hidden"
            onChange={e => { if(e.target.files[0]) onFileChange(name, e.target.files[0]); }} />
        </label>
      </div>
    ) : (
      <label className="block cursor-pointer">
        <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:border-red-400 hover:bg-red-50 transition">
          <Upload className="w-7 h-7 mx-auto mb-2 text-gray-300" />
          <p className="text-sm text-gray-500 mb-0.5">Click to upload</p>
          <p className="text-xs text-gray-400">PNG, JPG up to 10MB</p>
        </div>
        <input type="file" accept="image/*" className="hidden"
          onChange={e => { if(e.target.files[0]) onFileChange(name, e.target.files[0]); }} />
      </label>
    )}
  </div>
);

const GOAL_OPTIONS = ["Weight Loss","Weight Gain","Muscle Building","Bodybuilding","Athletic Training","General Fitness","Other"];
const MODE_OPTIONS = ["Offline", "Online"];
const BATCH_OPTIONS = {
  Online: ["Morning", "Mid Morning", "Evening"],
  Offline: ["Morning", "Evening", "Both"],
};

// ── Default form state ────────────────────────────────────────────────────────
const defaultForm = () => ({
  fullName:"", age:"", dateOfBirth:"", phoneNumber:"", email:"",
  emergencyContact:"", medicalConditions:"", attendanceId:"",
  gender:"",
  height:"", heightUnit:"cm",
  weight:"", weightUnit:"kg",
  measurementUnit:"cm",
  waist:"", hip:"", chest:"", arm:"", thigh:"",
  bloodGroup:"", bloodPressure:"", sugarLevel:"",
  bodyFat:"", neck:"", bmi:"", fitnessCategory:"",
  goal:"", goalOther:"", membershipMode:"Offline", batch:"",
  profession:"", address:"", city:"", state:"", pincode:"",
  packages:"", duration:"", services:"No",
  startDate: "",
  endDate:   "",
  issues:"None",
});

// ── Main Register/Edit component ──────────────────────────────────────────────
export const Register = () => {
  const navigate  = useNavigate();
  const location  = useLocation();
  const editData  = location.state?.editData;
  const isEdit    = !!editData;
  const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
  const isTrainer = loggedInUser?.role === 'trainer';

  const [activeTab,   setActiveTab]   = useState(
    location.state?.initialTab === "payment" && isEdit && !isTrainer ? "payment" : "member"
  );
  const [currentMember, setCurrentMember] = useState(editData || null);
  const [step,        setStep]        = useState(1);
  const [isSubmitting,setIsSubmitting]= useState(false);
  const [formData,    setFormData]    = useState(defaultForm());

  // Stores high-precision canonical values (cm / kg) to avoid rounding errors during unit switches
  const canonicalRef = useRef({
    height: null,
    weight: null,
    waist: null,
    neck: null,
    hip: null,
    chest: null,
    arm: null,
    thigh: null,
  });

  // imageFiles: new File objects chosen by user (null = keep existing)
  const [imageFiles, setImageFiles]   = useState({
    profileImage: null, frontBodyImage: null, sideBodyImage: null, backBodyImage: null,
  });
  // imagePreviews: what to show — starts as existing URL, replaced by blob URL when new file chosen
  const [imagePreviews, setImagePreviews] = useState({
    profileImage: null, frontBodyImage: null, sideBodyImage: null, backBodyImage: null,
  });

  // ── Pre-fill form when editing ─────────────────────────────────────────────
  useEffect(() => {
    if (!editData) return;
    const parts = (editData.address || "").split(", ");
    const addr  = parts[0] || "";
    const city  = parts[1] || "";
    const state = parts[2] || "";

    let dobForInput = "";
    if (editData.dateOfBirth) {
      if (editData.dateOfBirth.includes("/")) {
        const p = editData.dateOfBirth.split("/");
        if (p.length === 3) dobForInput = `${p[2]}-${p[1]}-${p[0]}`;
      } else {
        dobForInput = editData.dateOfBirth;
      }
    }

    const initialAge = dobForInput ? calculateAgeFromDOB(dobForInput) : null;

    const editMode = editData.membershipMode === "Online" ? "Online" : "Offline";
    const allowedEditBatches = BATCH_OPTIONS[editMode];
    const editBatch = editData.batch && allowedEditBatches.includes(editData.batch) ? editData.batch : "";

    const savedHeightUnit = HEIGHT_UNITS.some((u) => u.value === editData.heightUnit) ? editData.heightUnit : "cm";
    const savedWeightUnit = WEIGHT_UNITS.some((u) => u.value === editData.weightUnit) ? editData.weightUnit : "kg";
    const savedMeasUnit   = MEASUREMENT_UNITS.some((u) => u.value === editData.measurementUnit) ? editData.measurementUnit : "cm";

    const parseCanonicalNum = (v) => {
      if (v === "" || v === null || v === undefined) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };

    canonicalRef.current = {
      height: parseCanonicalNum(editData.height),
      weight: parseCanonicalNum(editData.weight),
      waist:  parseCanonicalNum(editData.waist),
      neck:   parseCanonicalNum(editData.neck),
      hip:    parseCanonicalNum(editData.hip),
      chest:  parseCanonicalNum(editData.chest),
      arm:    parseCanonicalNum(editData.arm),
      thigh:  parseCanonicalNum(editData.thigh),
    };

    setFormData({
      fullName:          editData.name        || "",
      age:               initialAge !== null ? String(initialAge) : "",
      dateOfBirth:       dobForInput,
      phoneNumber:       editData.phone       || "",
      email:             editData.emails      || "",
      emergencyContact:  "",
      medicalConditions: editData.description || "",
      attendanceId:      editData.attendanceId|| "",
      gender:            editData.gender      || "",
      height:            fromCanonical(canonicalRef.current.height, savedHeightUnit, HEIGHT_TO_CM, "cm", 4),
      heightUnit:        savedHeightUnit,
      weight:            fromCanonical(canonicalRef.current.weight, savedWeightUnit, WEIGHT_TO_KG, "kg", 4),
      weightUnit:        savedWeightUnit,
      measurementUnit:   savedMeasUnit,
      waist:             fromCanonical(canonicalRef.current.waist,  savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      hip:               fromCanonical(canonicalRef.current.hip,    savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      chest:             fromCanonical(canonicalRef.current.chest,  savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      arm:               fromCanonical(canonicalRef.current.arm,    savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      thigh:             fromCanonical(canonicalRef.current.thigh,  savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      bloodGroup:        editData.bloodGroup    || "",
      bloodPressure:     editData.bloodPressure || "",
      sugarLevel:        editData.sugarLevel    || "",
      bodyFat:           String(editData.bodyFat || ""),
      neck:              fromCanonical(canonicalRef.current.neck,   savedMeasUnit, MEASUREMENT_TO_CM, "cm", 4),
      bmi:               String(editData.bmi     || ""),
      fitnessCategory:   editData.statusLevel   || "",
      goal:              editData.goal && GOAL_OPTIONS.includes(editData.goal) ? editData.goal : (editData.goal ? "Other" : ""),
      goalOther:         editData.goal && !GOAL_OPTIONS.includes(editData.goal) ? editData.goal : "",
      membershipMode:    editMode,
      batch:             editBatch,
      profession:        editData.profession    || "",
      address:           addr,
      city,
      state,
      pincode:           editData.pincode   || "",
      packages:          editData.packages  || "",
      duration:          editData.duration ? String(editData.duration) : "",
      services:          editData.services  || "No",
      startDate:         editData.startDate?.split("T")[0] || "",
      endDate:           editData.endDate?.split("T")[0]   || "",
      issues:            editData.issues    || "None",
    });

    // Show existing images as previews — but imageFiles stays null (no new file chosen yet)
    setImagePreviews({
      profileImage:   editData.images?.profileImage   || null,
      frontBodyImage: editData.images?.frontBodyImage || null,
      sideBodyImage:  editData.images?.sideBodyImage  || null,
      backBodyImage:  editData.images?.backBodyImage  || null,
    });
  }, []); // run once on mount only

  // ── Canonical values + live BMI / Body Fat calculations ───────────────────
  const getCanonicalValue = (field, unit, factorMap, fallbackUnit) => {
    if (canonicalRef.current[field] !== null && canonicalRef.current[field] !== undefined) {
      return canonicalRef.current[field];
    }
    return toCanonical(formData[field], unit, factorMap, fallbackUnit);
  };

  const heightCm = getCanonicalValue("height", formData.heightUnit, HEIGHT_TO_CM, "cm");
  const weightKg = getCanonicalValue("weight", formData.weightUnit, WEIGHT_TO_KG, "kg");
  const waistCm  = getCanonicalValue("waist",  formData.measurementUnit, MEASUREMENT_TO_CM, "cm");
  const neckCm   = getCanonicalValue("neck",   formData.measurementUnit, MEASUREMENT_TO_CM, "cm");
  const hipCm    = getCanonicalValue("hip",    formData.measurementUnit, MEASUREMENT_TO_CM, "cm");

  const bmiResult = calculateBMIResult(heightCm, weightKg);
  const bodyFatResult = calculateBodyFatResult({
    gender: formData.gender,
    heightCm,
    waistCm,
    neckCm,
    hipCm,
  });

  const handleHeightValueChange = (val) => {
    canonicalRef.current.height = toCanonical(val, formData.heightUnit, HEIGHT_TO_CM, "cm");
    setFormData((prev) => ({ ...prev, height: val }));
  };

  const handleHeightUnitChange = (nextUnit) => {
    const { display, canonical } = convertUnitValue(
      formData.height,
      formData.heightUnit,
      nextUnit,
      HEIGHT_TO_CM,
      "cm",
      canonicalRef.current.height,
      4
    );
    canonicalRef.current.height = canonical;
    setFormData((prev) => ({ ...prev, heightUnit: nextUnit, height: display }));
  };

  const handleWeightValueChange = (val) => {
    canonicalRef.current.weight = toCanonical(val, formData.weightUnit, WEIGHT_TO_KG, "kg");
    setFormData((prev) => ({ ...prev, weight: val }));
  };

  const handleWeightUnitChange = (nextUnit) => {
    const { display, canonical } = convertUnitValue(
      formData.weight,
      formData.weightUnit,
      nextUnit,
      WEIGHT_TO_KG,
      "kg",
      canonicalRef.current.weight,
      4
    );
    canonicalRef.current.weight = canonical;
    setFormData((prev) => ({ ...prev, weightUnit: nextUnit, weight: display }));
  };

  const handleMeasurementValueChange = (field, val) => {
    canonicalRef.current[field] = toCanonical(val, formData.measurementUnit, MEASUREMENT_TO_CM, "cm");
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleMeasurementUnitChange = (nextUnit) => {
    const updatedFields = {};
    for (const field of MEASUREMENT_FIELDS) {
      const { display, canonical } = convertUnitValue(
        formData[field],
        formData.measurementUnit,
        nextUnit,
        MEASUREMENT_TO_CM,
        "cm",
        canonicalRef.current[field],
        4
      );
      canonicalRef.current[field] = canonical;
      updatedFields[field] = display;
    }
    setFormData((prev) => ({
      ...prev,
      ...updatedFields,
      measurementUnit: nextUnit,
    }));
  };

  // ── Auto-sync Age from DOB ─────────────────────────────────────────────────
  useEffect(() => {
    const nextAge = formData.dateOfBirth ? calculateAgeFromDOB(formData.dateOfBirth) : null;
    const nextAgeStr = nextAge !== null ? String(nextAge) : "";
    if (formData.age !== nextAgeStr) {
      setFormData(prev => ({ ...prev, age: nextAgeStr }));
    }
  }, [formData.dateOfBirth, formData.age]);

  const handleChange = e => {
    const { name, value } = e.target;
    if (name === "dateOfBirth") {
      if (!value) {
        setFormData(prev => ({ ...prev, dateOfBirth: "", age: "" }));
        return;
      }
      if (isFutureDob(value)) {
        toast.error("Date of Birth cannot be in the future");
        setFormData(prev => ({ ...prev, dateOfBirth: "", age: "" }));
        return;
      }
      const computedAge = calculateAgeFromDOB(value);
      setFormData(prev => ({
        ...prev,
        dateOfBirth: value,
        age: computedAge !== null ? String(computedAge) : "",
      }));
      return;
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // Called when user picks a new image file
  const handleFileChange = (fieldName, file) => {
    setImageFiles(prev => ({ ...prev, [fieldName]: file }));
    setImagePreviews(prev => ({ ...prev, [fieldName]: URL.createObjectURL(file) }));
  };

  // Remove image — clears both the file and the preview
  const handleRemove = (fieldName) => {
    setImageFiles(prev => ({ ...prev, [fieldName]: null }));
    setImagePreviews(prev => ({ ...prev, [fieldName]: null }));
  };

  const isValidPhone = p => /^\d{10}$/.test(p);

  // ── Step validation before Next ────────────────────────────────────────────
  const handleNext = () => {
    if (step === 1) {
      if (!formData.fullName.trim()) return toast.error("Full name is required");
      if (formData.dateOfBirth && isFutureDob(formData.dateOfBirth))
        return toast.error("Date of Birth cannot be in the future");
      if (!isTrainer && formData.phoneNumber && !isValidPhone(formData.phoneNumber))
        return toast.error("Invalid 10-digit phone number");
    }
    if (step === 2 && !formData.gender) return toast.error("Please select gender");
    if (step < 4) setStep(s => s + 1);
  };

  const handleBack = () => { if (step > 1) setStep(s => s - 1); };

  const handlePaymentEditSuccess = (updatedMember) => {
    if (updatedMember) {
      setCurrentMember(updatedMember);
      setFormData(prev => ({
        ...prev,
        packages:  updatedMember.packages || prev.packages,
        duration:  String(updatedMember.duration || prev.duration),
        startDate: updatedMember.startDate ? toLocalDateStr(updatedMember.startDate) : prev.startDate,
        endDate:   updatedMember.endDate ? toLocalDateStr(updatedMember.endDate) : prev.endDate,
      }));
    }
    toast.success("Payment updated successfully!");
    setTimeout(() => navigate("/members"), 1200);
  };

  // ── Final submit — ONLY called by the submit button on step 4 ──────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (step !== 4) return; // safety guard
    if (formData.dateOfBirth && isFutureDob(formData.dateOfBirth)) {
      toast.error("Date of Birth cannot be in the future");
      return;
    }

    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("name",          formData.fullName);
      fd.append("age",           formData.age);
      fd.append("dateOfBirth",   formData.dateOfBirth);
      fd.append("gender",        formData.gender);
      fd.append("emails",        formData.email);
      if (!isTrainer) {
        fd.append("phone",         formData.phoneNumber);
        fd.append("address",       [formData.address, formData.city, formData.state].filter(Boolean).join(", "));
        fd.append("pincode",       formData.pincode);
      }
      const formatCanonicalForSubmit = (field, unit, factorMap, fallbackUnit) => {
        const val = getCanonicalValue(field, unit, factorMap, fallbackUnit);
        return val === null || val === undefined ? "" : String(val);
      };

      const chestCm = getCanonicalValue("chest", formData.measurementUnit, MEASUREMENT_TO_CM, "cm");
      const armCm   = getCanonicalValue("arm",   formData.measurementUnit, MEASUREMENT_TO_CM, "cm");
      const thighCm = getCanonicalValue("thigh", formData.measurementUnit, MEASUREMENT_TO_CM, "cm");

      fd.append("profession",    formData.profession);
      fd.append("height",        formatCanonicalForSubmit("height", formData.heightUnit, HEIGHT_TO_CM, "cm"));
      fd.append("heightUnit",    formData.heightUnit || "cm");
      fd.append("weight",        formatCanonicalForSubmit("weight", formData.weightUnit, WEIGHT_TO_KG, "kg"));
      fd.append("weightUnit",    formData.weightUnit || "kg");
      fd.append("measurementUnit", formData.measurementUnit || "cm");
      fd.append("bmi",           bmiResult?.bmi || "");
      fd.append("waist",         waistCm !== null && waistCm !== undefined ? String(waistCm) : "");
      fd.append("hip",           hipCm !== null && hipCm !== undefined ? String(hipCm) : "");
      fd.append("neck",          neckCm !== null && neckCm !== undefined ? String(neckCm) : "");
      fd.append("chest",         chestCm !== null && chestCm !== undefined ? String(chestCm) : "");
      fd.append("arm",           armCm !== null && armCm !== undefined ? String(armCm) : "");
      fd.append("thigh",         thighCm !== null && thighCm !== undefined ? String(thighCm) : "");
      fd.append("bodyFat",       bodyFatResult?.bodyFat || "");
      fd.append("bloodPressure", formData.bloodPressure || "");
      fd.append("sugarLevel",    formData.sugarLevel    || "");
      fd.append("bloodGroup",    formData.bloodGroup    || "O+");
      fd.append("issues",        formData.issues        || "None");
      fd.append("description",   formData.medicalConditions || "None");
      fd.append("goal",          formData.goal === "Other" ? formData.goalOther : formData.goal);
      fd.append("membershipMode", formData.membershipMode || "Offline");
      fd.append("batch",          formData.batch || "");
      if (isEdit) {
        if (formData.packages)  fd.append("packages",  formData.packages);
        if (formData.duration)  fd.append("duration",  formData.duration);
        if (formData.startDate) fd.append("startDate", formData.startDate);
        if (formData.endDate)   fd.append("endDate",   formData.endDate);
      }
      fd.append("services",      formData.services);
      fd.append("attendanceId",  formData.attendanceId || "");

      // Only append image if a NEW file was chosen — backend keeps existing if not sent
      if (imageFiles.profileImage)   fd.append("profileImage",   imageFiles.profileImage);
      if (imageFiles.frontBodyImage) fd.append("frontBodyImage", imageFiles.frontBodyImage);
      if (imageFiles.sideBodyImage)  fd.append("sideBodyImage",  imageFiles.sideBodyImage);
      if (imageFiles.backBodyImage)  fd.append("backBodyImage",  imageFiles.backBodyImage);

      const url = isEdit ? `/update/${editData._id}` : `/register`;

      await CustomBaseUrl.post(url, fd, { headers: { "Content-Type": "multipart/form-data" } });

      toast.success(isEdit ? "Member updated!" : "Registered successfully!");
      setTimeout(() => navigate("/members"), 1200);
    } catch (err) {
      console.error("Submit error:", err);
      toast.error(err.response?.data?.message || "Submission failed!");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Step Indicator ─────────────────────────────────────────────────────────
  const renderStepIndicator = () => (
    <div className="mb-7">
      <div className="flex items-center mb-1.5">
        {[1,2,3,4].map((n,i) => (
          <React.Fragment key={n}>
            <div onClick={() => isEdit && n < step && setStep(n)}
              className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-xs transition-all flex-shrink-0
                ${step===n?'bg-red-600 text-white shadow-md scale-110':step>n?'bg-green-500 text-white cursor-pointer':'bg-gray-200 text-gray-500'}`}>
              {step > n ? "✓" : n}
            </div>
            {i < 3 && <div className={`flex-1 h-1 mx-1.5 rounded-full transition-all ${step>n?'bg-green-400':'bg-gray-200'}`}/>}
          </React.Fragment>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-gray-400 px-0.5">
        <span>Basic Info</span><span>Measurements</span><span>Address</span><span>Photos</span>
      </div>
    </div>
  );

  // ── Step 1 ─────────────────────────────────────────────────────────────────
  const renderStep1 = () => (
    <>
      <h3 className="font-bold text-xl text-gray-800 mb-5">Basic Information</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
        <Input label="Full Name"         name="fullName"        value={formData.fullName}        onChange={handleChange} placeholder="Full name" required />
        <Input label="Age"               name="age"             value={formData.age}             type="number" placeholder="Auto-calculated from DOB" readOnly />
        <Input label="Date of Birth"     name="dateOfBirth"     value={formData.dateOfBirth}     onChange={handleChange} type="date" max={toLocalDateStr(new Date())} />
        {!isTrainer && <Input label="Phone Number"      name="phoneNumber"     value={formData.phoneNumber}     onChange={handleChange} type="tel" placeholder="10-digit phone" />}
        <Input label="Email"             name="email"           value={formData.email}           onChange={handleChange} type="email" placeholder="Email address" />
        {!isTrainer && <Input label="Emergency Contact" name="emergencyContact"value={formData.emergencyContact}onChange={handleChange} type="tel" placeholder="Emergency phone" />}
        <div className="mb-3">
          <label className="block mb-1.5 text-sm font-semibold text-gray-700">
            Attendance ID <span className="text-gray-400 font-normal text-xs">(from XLS machine)</span>
          </label>
          <input name="attendanceId" value={formData.attendanceId} onChange={handleChange}
            placeholder="e.g. 18, 31 (from 01USERLIST.XLS)"
            className="w-full border-2 border-blue-200 bg-blue-50 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400 transition text-sm" />
          <p className="text-[10px] text-blue-500 mt-1">Links this member to attendance records</p>
        </div>
        <Select label="Goal" name="goal" value={formData.goal} onChange={handleChange} options={GOAL_OPTIONS} />
        {formData.goal === "Other" && (
          <Input label="Custom Goal" name="goalOther" value={formData.goalOther} onChange={handleChange} placeholder="Describe the goal" />
        )}
        <Input label="Medical Conditions" name="medicalConditions" value={formData.medicalConditions} onChange={handleChange} placeholder="Any conditions (optional)" isTextArea />
        <div>
          <div className="mb-3">
            <label className="block mb-1.5 text-sm font-semibold text-gray-700">Mode</label>
            <div className="inline-flex w-full bg-white border-2 border-gray-200 rounded-xl p-1 gap-1">
              {MODE_OPTIONS.map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFormData(prev => (
                    prev.membershipMode === mode
                      ? prev
                      : { ...prev, membershipMode: mode, batch: "" }
                  ))}
                  className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    formData.membershipMode === mode
                      ? "bg-red-600 text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-gray-400 mt-1">Select Offline or Online membership mode</p>
          </div>

          <div className="mb-3">
            <label className="block mb-1.5 text-sm font-semibold text-gray-700">Batch</label>
            <div className="grid grid-cols-3 w-full bg-white border-2 border-gray-200 rounded-xl p-1 gap-1">
              {(BATCH_OPTIONS[formData.membershipMode] || BATCH_OPTIONS.Offline).map(batchOpt => (
                <button
                  key={batchOpt}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, batch: batchOpt }))}
                  className={`py-2 px-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    formData.batch === batchOpt
                      ? "bg-red-600 text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {batchOpt}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              {formData.membershipMode === "Online"
                ? "Select Online batch (Morning, Mid Morning, or Evening)"
                : "Select Offline batch (Morning, Evening, or Both)"}
            </p>
          </div>
        </div>
      </div>
    </>
  );

  // ── Step 2 ─────────────────────────────────────────────────────────────────
  const renderStep2 = () => {
    const mUnit = formData.measurementUnit || "cm";
    return (
      <>
        <h3 className="font-bold text-xl text-gray-800 mb-5">Body Measurements</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
          {/* 1. Gender & 2. Blood Group */}
          <Select label="Gender"      name="gender"     value={formData.gender}     onChange={handleChange} options={["Male","Female","Other"]} required />
          <Select label="Blood Group" name="bloodGroup" value={formData.bloodGroup} onChange={handleChange} options={["A+","A-","B+","B-","AB+","AB-","O+","O-"]} />

          {/* 3. Height + Unit Dropdown */}
          <SplitUnitInput
            label="Height"
            name="height"
            value={formData.height}
            onValueChange={handleHeightValueChange}
            unit={formData.heightUnit}
            onUnitChange={handleHeightUnitChange}
            unitOptions={HEIGHT_UNITS}
            placeholder={`Enter height (${formData.heightUnit})`}
            ariaUnitLabel="Height unit"
          />

          {/* 4. Weight + Unit Dropdown */}
          <SplitUnitInput
            label="Weight"
            name="weight"
            value={formData.weight}
            onValueChange={handleWeightValueChange}
            unit={formData.weightUnit}
            onUnitChange={handleWeightUnitChange}
            unitOptions={WEIGHT_UNITS}
            placeholder={`Enter weight (${formData.weightUnit})`}
            ariaUnitLabel="Weight unit"
          />

          {/* 5. Body Measurements Heading + Unit Dropdown */}
          <div className="md:col-span-2 mt-2 mb-3 pt-3 border-t border-gray-200 flex items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-gray-900">Measurements</h4>
            <select
              aria-label="Measurement unit"
              value={mUnit}
              onChange={(e) => handleMeasurementUnitChange(e.target.value)}
              className="border-2 border-gray-200 bg-white hover:border-gray-300 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-red-400 cursor-pointer transition"
            >
              {MEASUREMENT_UNITS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 6–11. Body Measurement Fields */}
          <Input
            label={`Waist (${mUnit})`}
            name="waist"
            type="number"
            step="any"
            min="0"
            value={formData.waist}
            onChange={(e) => handleMeasurementValueChange("waist", e.target.value)}
            placeholder={mUnit}
          />
          <Input
            label={`Neck (${mUnit})`}
            name="neck"
            type="number"
            step="any"
            min="0"
            value={formData.neck}
            onChange={(e) => handleMeasurementValueChange("neck", e.target.value)}
            placeholder={mUnit}
          />
          <Input
            label={`Hip (${mUnit})`}
            name="hip"
            type="number"
            step="any"
            min="0"
            value={formData.hip}
            onChange={(e) => handleMeasurementValueChange("hip", e.target.value)}
            placeholder={formData.gender === "Male" ? `Optional for Male (${mUnit})` : mUnit}
          />
          <Input
            label={`Chest (${mUnit})`}
            name="chest"
            type="number"
            step="any"
            min="0"
            value={formData.chest}
            onChange={(e) => handleMeasurementValueChange("chest", e.target.value)}
            placeholder={mUnit}
          />
          <Input
            label={`Arm (${mUnit})`}
            name="arm"
            type="number"
            step="any"
            min="0"
            value={formData.arm}
            onChange={(e) => handleMeasurementValueChange("arm", e.target.value)}
            placeholder={mUnit}
          />
          <Input
            label={`Thigh (${mUnit})`}
            name="thigh"
            type="number"
            step="any"
            min="0"
            value={formData.thigh}
            onChange={(e) => handleMeasurementValueChange("thigh", e.target.value)}
            placeholder={mUnit}
          />

          {/* 12. BMI Card | Body Fat Card */}
          <div className="md:col-span-2 mt-1 mb-4 bg-white rounded-xl border-2 border-gray-200 overflow-hidden grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-200">
            {/* Left Card – BMI */}
            <div className={`p-4 flex flex-col justify-between ${bmiResult ? bmiResult.cardBg : "bg-white"}`}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">BMI</p>
                {bmiResult && (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${bmiResult.badgeBg}`}>
                    {bmiResult.category}
                  </span>
                )}
              </div>
              {bmiResult ? (
                <div className="flex items-baseline gap-2.5">
                  <span className={`text-2xl font-black leading-none ${bmiResult.textColor}`}>
                    {bmiResult.bmi}
                  </span>
                  <span className="text-xs text-gray-500 font-medium">{bmiResult.hint}</span>
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-medium">
                  Enter valid height and weight to calculate BMI.
                </p>
              )}
            </div>

            {/* Right Card – Body Fat */}
            <div className="p-4 flex flex-col justify-between bg-white">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Body Fat</p>
                {!bodyFatResult.insufficient && bodyFatResult.status && (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${bodyFatResult.badgeBg}`}>
                    {bodyFatResult.status}
                  </span>
                )}
              </div>
              {!bodyFatResult.insufficient && bodyFatResult.bodyFat ? (
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-black leading-none text-gray-900">
                    {bodyFatResult.bodyFat}%
                  </span>
                  <span className="text-xs text-gray-500 font-medium">U.S. Navy method</span>
                </div>
              ) : (
                <p className="text-xs text-amber-600 font-medium">
                  {bodyFatResult.message || "Insufficient measurements"}
                </p>
              )}
            </div>
          </div>

          {/* 13. Blood Pressure & 14. Sugar Level */}
          <Input label="Blood Pressure"      name="bloodPressure" value={formData.bloodPressure} onChange={handleChange} placeholder="e.g. 120/80" />
          <Input label="Sugar Level (mg/dL)" name="sugarLevel"    value={formData.sugarLevel}    onChange={handleChange} type="number" placeholder="mg/dL" />
        </div>
      </>
    );
  };

  // ── Step 3 ─────────────────────────────────────────────────────────────────
  const renderStep3 = () => (
    <>
      <h3 className="font-bold text-xl text-gray-800 mb-5">Address & Membership</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
        <Input label="Profession" name="profession" value={formData.profession} onChange={handleChange} placeholder="e.g. Engineer" />
        {!isTrainer ? (
          <>
            <Input label="Pincode"    name="pincode"    value={formData.pincode}    onChange={handleChange} placeholder="6-digit pincode" />
            <div className="md:col-span-2">
              <Input label="Address" name="address" value={formData.address} onChange={handleChange} placeholder="Street address" isTextArea />
            </div>
            <Input label="City"  name="city"  value={formData.city}  onChange={handleChange} placeholder="City" />
            <Input label="State" name="state" value={formData.state} onChange={handleChange} placeholder="State" />
          </>
        ) : (
          <div className="md:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
            Address and location details are restricted and managed by Admin.
          </div>
        )}
        {/* <div className="md:col-span-2 border-t border-gray-100 pt-4 mt-1">
          <h4 className="font-bold text-gray-700 mb-3 text-sm">Membership Details</h4>
        </div>
        <Select label="Package"           name="packages" value={formData.packages} onChange={handleChange} options={["Basic","Standard","Premium","Offer","Custom"]} />
        <Select label="Duration (months)" name="duration" value={formData.duration} onChange={handleChange} options={["1","2","3","4","5","6","7","8","9","10","11","12"]} />
        <Input  label="Start Date" name="startDate" value={formData.startDate} onChange={handleChange} type="date" />
        <Input  label="End Date"   name="endDate"   value={formData.endDate}   onChange={handleChange} type="date" />
        <Select label="Services" name="services" value={formData.services} onChange={handleChange} options={["No","Personal Training","Custom Workout","Custom Diet","Rehab Therapy","All"]} />
        <Select label="Medical Issues" name="issues" value={formData.issues} onChange={handleChange} options={["None","Diabetes","Hypertension","Heart Disease","Arthritis","Other"]} /> */}
      </div>
    </>
  );

  // ── Step 4 — Photos. NO auto-submit. User must click the button. ───────────
  const renderStep4 = () => (
    <>
      <h3 className="font-bold text-xl text-gray-800 mb-1">
        {isEdit ? "Update Photos" : "Progress Photos"}
      </h3>
      <p className="text-sm text-gray-400 mb-5">
        {isEdit
          ? "Existing photos shown below. Upload new ones to replace, or leave as-is."
          : "Optional — upload photos. Click the button below to finish registration."
        }
      </p>

      <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
        <ImageUploadField label="Profile Photo 📸"  name="profileImage"
          onFileChange={handleFileChange} preview={imagePreviews.profileImage}   onRemove={handleRemove} />
        {!isTrainer && (
          <>
            <ImageUploadField label="Front View 🧍"     name="frontBodyImage"
              onFileChange={handleFileChange} preview={imagePreviews.frontBodyImage} onRemove={handleRemove} />
            <ImageUploadField label="Side View 👤"      name="sideBodyImage"
              onFileChange={handleFileChange} preview={imagePreviews.sideBodyImage}  onRemove={handleRemove} />
            <ImageUploadField label="Back View 🔙"      name="backBodyImage"
              onFileChange={handleFileChange} preview={imagePreviews.backBodyImage}  onRemove={handleRemove} />
          </>
        )}
      </div>

      {/* Summary */}
      <div className="mt-5 p-4 bg-slate-50 rounded-xl border border-slate-100">
        <p className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Summary</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
          <span>Name: <strong>{formData.fullName}</strong></span>
          {!isTrainer && <span>Phone: <strong>{formData.phoneNumber}</strong></span>}
          <span>Mode: <strong>{formData.membershipMode || "Offline"}</strong></span>
          <span>Batch: <strong>{formData.batch || "—"}</strong></span>
          {formData.packages || formData.endDate ? (
            <>
              <span>Package: <strong>{formData.packages || "—"}</strong></span>
              <span>Duration: <strong>{formData.duration ? (/month|day/i.test(formData.duration) ? formData.duration : `${formData.duration} month(s)`) : "—"}</strong></span>
              <span>Start: <strong>{formData.startDate || "—"}</strong></span>
              <span>End: <strong>{formData.endDate || "—"}</strong></span>
            </>
          ) : (
            <span className="col-span-2 text-sky-700 font-semibold">Membership: New Member (Assigned upon first payment)</span>
          )}
          {formData.attendanceId && <span>Att. ID: <strong className="text-blue-600">{formData.attendanceId}</strong></span>}
        </div>
        {isEdit && (
          <p className="text-[11px] text-amber-600 mt-2 font-medium">
            ℹ️ Only newly uploaded photos will replace existing ones.
          </p>
        )}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-200 to-blue-200 py-8 px-4">
      <Toaster position="top-right" />
      <div className="max-w-4xl mx-auto">

        <button type="button" onClick={() => navigate("/members")}
          className="flex items-center gap-2 text-slate-500 hover:text-slate-800 mb-4 text-sm font-medium transition">
          <ArrowLeft size={15} /> Back to Members
        </button>

        <div className="bg-white shadow-xl rounded-2xl p-6 sm:p-8">
          {/* Edit Mode Tabs (Admin Only) */}
          {isEdit && !isTrainer && (
            <div className="flex gap-2 p-1.5 bg-slate-100 rounded-2xl mb-6 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setActiveTab("member")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all ${
                  activeTab === "member"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <User size={16} className={activeTab === "member" ? "text-red-600" : ""} />
                Edit Member
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("payment")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all ${
                  activeTab === "payment"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <CreditCard size={16} className={activeTab === "payment" ? "text-red-600" : ""} />
                Edit Payment
              </button>
            </div>
          )}

          {activeTab === "payment" && isEdit && !isTrainer ? (
            <>
              <div className="text-center mb-6">
                <div className="w-20 h-20 bg-white rounded-2xl shadow flex items-center justify-center mx-auto mb-3 overflow-hidden">
                  <img src="/logo.jpeg" alt="WFC logo" className="w-full h-full object-cover" />
                </div>
                <h1 className="text-2xl font-bold text-gray-800">Edit Payment</h1>
                <p className="text-gray-400 text-sm mt-1">
                  Update membership package and payment details for {currentMember?.name || editData?.name}
                </p>
              </div>
              <AddPayment
                editMember={currentMember || editData}
                embedded={true}
                onEditSuccess={handlePaymentEditSuccess}
              />
            </>
          ) : (
            <>
              {/* Header */}
              <div className="text-center mb-6">
                <div className="w-24 h-24 bg-white rounded-2xl shadow flex items-center justify-center mx-auto mb-3 overflow-hidden">
                  <img src="/logo.jpeg" alt="WFC logo" className="w-full h-full object-cover" />
                </div>
                <h1 className="text-2xl font-bold text-gray-800">{isEdit ? "Edit Member" : "New Registration"}</h1>
                <p className="text-gray-400 text-sm mt-1">{isEdit ? "Update member details" : "4 steps to complete"}</p>
              </div>

              {renderStepIndicator()}

              {/* Render step content OUTSIDE the form to prevent any accidental submit */}
              <div className="bg-gray-50 p-5 rounded-xl mb-6">
                {step === 1 && renderStep1()}
                {step === 2 && renderStep2()}
                {step === 3 && renderStep3()}
                {step === 4 && renderStep4()}
              </div>

              {/* Navigation buttons — ALL type="button" EXCEPT the final submit */}
              <div className="flex items-center justify-between gap-4 pt-4 border-t border-gray-100">
                {step > 1 ? (
                  <button type="button" onClick={handleBack}
                    className="flex items-center gap-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold px-5 py-2.5 rounded-xl transition text-sm">
                    ← Back
                  </button>
                ) : <div />}

                {step < 4 ? (
                  <button type="button" onClick={handleNext}
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-semibold px-6 py-2.5 rounded-xl transition text-sm shadow-sm">
                    Next Step →
                  </button>
                ) : (
                  /* This is the ONLY submit trigger — completely outside any <form> tag */
                  <button type="button" disabled={isSubmitting} onClick={handleSubmit}
                    className="flex items-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white font-semibold px-8 py-2.5 rounded-xl transition text-sm shadow-sm">
                    {isSubmitting ? (
                      <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      &nbsp;{isEdit ? "Updating…" : "Registering…"}</>
                    ) : (
                      <><Check size={16} /> {isEdit ? "Update Member" : "Complete Registration"}</>
                    )}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {(activeTab === "member" || !isEdit || isTrainer) && (
          <p className="text-center text-xs text-gray-400 mt-4">Step {step} of 4</p>
        )}
      </div>
    </div>
  );
};

export default Register;

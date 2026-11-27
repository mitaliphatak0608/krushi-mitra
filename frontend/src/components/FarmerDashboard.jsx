import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Sprout, Home, User as UserIcon, FileText,
  MessageCircle, CloudSun, CheckCircle2,
  AlertCircle, UploadCloud, Leaf, LogOut, Check,
  Wheat, Loader2, Phone, ExternalLink, Plus, Smartphone
} from "lucide-react";
import "./dashboard.css";
import NotificationBell from "./NotificationBell";

// Eligibility is now evaluated server-side — one source of truth.
const ELIGIBILITY_ENDPOINT = "http://localhost:8000/eligibility";

// --- 2. EXPANDED MULTILINGUAL DICTIONARY ---
const DASH_TEXT = {
  en: { 
    // Sidebar & Home
    dash: "Farmer Dashboard", home: "Home Overview", profile: "Personalization", docs: "Info & Documents", 
    talk: "Talk to Krushi Mitra", out: "Sign Out", welcome: "Welcome back", weather: "Region & Weather", 
    elig: "Scheme Eligibility", active: "Active Crop Status", rec: "Recommended Schemes for Your Farm", ask: "Ask Krushi Mitra",
    
    // Personalization Tab
    persTitle: "Farm & Profile Personalization", persSub: "Keep your crop, land, and income data updated for real-time recommendations.",
    sec1: "1. Basic & Land Information", nameLabel: "Full Name", phoneLabel: "WhatsApp / Mobile Number", phoneLinked: "Auto-linked to WhatsApp Voice Bot", langLabel: "Preferred Language", landLabel: "Landholding (Hectares)", regLabel: "Farming Region", catLabel: "Social Category",
    sec2: "2. Crop & Agricultural Details", cropLabel: "Current Crop Season", primCropLabel: "Primary Crop Category", orgLabel: "Organic Farming Practice?",
    sec3: "3. Income & Financial Details", incLabel: "Estimated Annual Farm Income (₹)", taxLabel: "Do you pay Income Tax?", loanLabel: "Active Outstanding Crop Loan?",
    saveBtn: "Save Profile & Update Schemes",
    saveSuccess: "Profile saved! Recommended schemes and WhatsApp bot are updated with your farm personalization.",
    
    // Documents Tab
    docTitle: "Stored Documents & Records", docSub: "Verified documents required across central and state welfare portals.",
    doc1Name: "7/12 & 8A Extract (Land Record)", doc1Desc: "Verified against MahaDBT portal.", viewRec: "View Record",
    doc2Name: "Identity Proof", doc2Desc: "Verified and linked to DBT account.", viewDet: "View Details",
    doc3Name: "Bank Passbook / Sowing Certificate", doc3Desc: "Required for crop insurance claims and loan interest subvention.", uploadBtn: "Upload Document",
    uploadedBadge: "Uploaded & Verified",
    viewDoc: "View Document",
    reuploadBtn: "Replace File",
    uploading: "Uploading...",
    uploadSuccess: "uploaded and saved successfully!",
    uploadExtra: "+ Upload Additional Farm Document (e.g. Soil Health Card, KCC Sanction)",
  },
  hi: { 
    dash: "किसान डैशबोर्ड", home: "होम अवलोकन", profile: "प्रोफ़ाइल", docs: "दस्तावेज़", 
    talk: "कृषी मित्र से बात करें", out: "लॉग आउट", welcome: "वापसी पर स्वागत है", weather: "क्षेत्र और मौसम", 
    elig: "योजना पात्रता", active: "वर्तमान फसल स्थिति", rec: "आपके खेत के लिए अनुशंसित योजनाएं", ask: "कृषी मित्र से पूछें",
    
    persTitle: "खेत और प्रोफ़ाइल वैयक्तिकरण", persSub: "वास्तविक समय की सिफारिशों के लिए अपनी फसल, भूमि और आय डेटा को अद्यतित रखें।",
    sec1: "1. बुनियादी और भूमि जानकारी", nameLabel: "पूरा नाम", phoneLabel: "व्हाट्सएप / मोबाइल नंबर", phoneLinked: "व्हाट्सएप वॉइस बॉट से ऑटो-लिंक", langLabel: "पसंदीदा भाषा", landLabel: "भूमि (हेक्टेयर)", regLabel: "कृषि क्षेत्र", catLabel: "सामाजिक श्रेणी",
    sec2: "2. फसल और कृषि विवरण", cropLabel: "वर्तमान फसल का मौसम", primCropLabel: "प्राथमिक फसल श्रेणी", orgLabel: "जैविक खेती का अभ्यास?",
    sec3: "3. आय और वित्तीय विवरण", incLabel: "अनुमानित वार्षिक कृषि आय (₹)", taxLabel: "क्या आप आयकर देते हैं?", loanLabel: "सक्रिय बकाया फसल ऋण?",
    saveBtn: "प्रोफ़ाइल सहेजें और योजनाएं अपडेट करें",
    saveSuccess: "प्रोफ़ाइल सहेज ली गई! वेबसाइट और व्हाट्सएप बॉट दोनों अपडेट हो गए हैं।",
    
    docTitle: "संग्रहीत दस्तावेज़ और रिकॉर्ड", docSub: "केंद्रीय और राज्य कल्याण पोर्टल पर आवश्यक सत्यापित दस्तावेज़।",
    doc1Name: "7/12 और 8A (भूमि रिकॉर्ड)", doc1Desc: "महाडीबीटी पोर्टल से सत्यापित।", viewRec: "रिकॉर्ड देखें",
    doc2Name: "पहचान प्रमाण", doc2Desc: "सत्यापित और डीबीटी खाते से जुड़ा हुआ।", viewDet: "विवरण देखें",
    doc3Name: "बैंक पासबुक / बुवाई प्रमाण पत्र", doc3Desc: "फसल बीमा दावों और ऋण ब्याज छूट के लिए आवश्यक।", uploadBtn: "दस्तावेज़ अपलोड करें",
    uploadedBadge: "अपलोड और सत्यापित",
    viewDoc: "दस्तावेज़ देखें",
    reuploadBtn: "फ़ाइल बदलें",
    uploading: "अपलोड हो रहा है...",
    uploadSuccess: "सफलतापूर्वक अपलोड और सहेजा गया!",
    uploadExtra: "+ अन्य कृषि दस्तावेज़ अपलोड करें (जैसे मृदा कार्ड, केसीसी)",
  },
  mr: { 
    dash: "शेतकरी डॅशबोर्ड", home: "होम विहंगावलोकन", profile: "प्रोफाइल", docs: "कागदपत्रे", 
    talk: "कृषी मित्रशी बोला", out: "लॉग आउट", welcome: "परत आल्याबद्दल स्वागत आहे", weather: "प्रदेश आणि हवामान", 
    elig: "योजना पात्रता", active: "सध्याची पीक स्थिती", rec: "तुमच्या शेतासाठी शिफारस केलेल्या योजना", ask: "कृषी मित्रला विचारा",
    
    persTitle: "शेत आणि प्रोफाइल वैयक्तिकीकरण", persSub: "रिअल-टाइम शिफारसींसाठी तुमचा पीक, जमीन आणि उत्पन्नाचा डेटा अपडेट ठेवा.",
    sec1: "1. मूलभूत आणि जमिनीची माहिती", nameLabel: "पूर्ण नाव", phoneLabel: "व्हॉट्सॲप / मोबाईल नंबर", phoneLinked: "व्हॉट्सॲप व्हॉइस बॉटशी ऑटो-लिंक", langLabel: "पसंतीची भाषा", landLabel: "जमीन (हेक्टर)", regLabel: "शेतीचा प्रदेश", catLabel: "सामाजिक प्रवर्ग",
    sec2: "2. पीक आणि कृषी तपशील", cropLabel: "सध्याचा पीक हंगाम", primCropLabel: "प्राथमिक पीक श्रेणी", orgLabel: "सेंद्रिय शेतीचा सराव?",
    sec3: "3. उत्पन्न आणि आर्थिक तपशील", incLabel: "अंदाजित वार्षिक कृषी उत्पन्न (₹)", taxLabel: "तुम्ही आयकर भरता का?", loanLabel: "सक्रिय थकीत पीक कर्ज?",
    saveBtn: "प्रोफाइल सेव्ह करा आणि योजना अपडेट करा",
    saveSuccess: "प्रोफाइल सेव्ह झाली! वेबसाइट आणि व्हॉट्सॲप बॉट दोन्हीवर तुमची प्रोफाइल अपडेट झाली आहे.",
    
    docTitle: "संचित कागदपत्रे आणि रेकॉर्ड", docSub: "केंद्र आणि राज्य कल्याण पोर्टलवर आवश्यक सत्यापित कागदपत्रे.",
    doc1Name: "7/12 आणि 8A उतारा (जमिनीचा रेकॉर्ड)", doc1Desc: "महाडीबीटी पोर्टलवरून सत्यापित.", viewRec: "रेकॉर्ड पहा",
    doc2Name: "ओळख पुरावा", doc2Desc: "सत्यापित आणि डीबीटी खात्याशी जोडलेले.", viewDet: "तपशील पहा",
    doc3Name: "बँक पासबुक / पेरणी प्रमाणपत्र", doc3Desc: "पीक विमा दावे आणि कर्ज व्याज सवलतीसाठी आवश्यक.", uploadBtn: "कागदपत्र अपलोड करा",
    uploadedBadge: "अपलोड आणि सत्यापित",
    viewDoc: "कागदपत्र पहा",
    reuploadBtn: "फाइल बदला",
    uploading: "अपलोड होत आहे...",
    uploadSuccess: "यशस्वीरित्या अपलोड आणि सेव्ह झाले!",
    uploadExtra: "+ इतर शेती कागदपत्र अपलोड करा (उदा. मृदा आरोग्य पत्रिका)",
  }
};

// --- STATUS BADGE HELPER ---
// Returns display config for a scheme's application_status code
function getStatusBadge(status) {
  const cfg = {
    open:          { emoji: "🟢", label: "Open",                        color: "#15803d", bg: "#dcfce7", border: "#86efac" },
    seasonal:      { emoji: "🟢", label: "Open / Seasonal",             color: "#0369a1", bg: "#e0f2fe", border: "#7dd3fc" },
    active_auto:   { emoji: "🟢", label: "Active — Auto-linked",        color: "#15803d", bg: "#dcfce7", border: "#86efac" },
    portal_closed: { emoji: "🟠", label: "Portal Closed — Reopening Soon", color: "#92400e", bg: "#fef3c7", border: "#fcd34d" },
    closed:        { emoji: "🔴", label: "Closed",                      color: "#991b1b", bg: "#fee2e2", border: "#fca5a5" },
    cycle_based:   { emoji: "🟡", label: "Cycle-Based",                 color: "#92400e", bg: "#fef3c7", border: "#fcd34d" },
    unconfirmed:   { emoji: "🟡", label: "Window Not Confirmed",        color: "#92400e", bg: "#fef3c7", border: "#fcd34d" },
  };
  return cfg[status] || cfg.open;
}

// --- 3. SIDEBAR COMPONENT ---
function Sidebar({ activeTab, setActiveTab, onLogout, t }) {
  const navItems = [
    { id: "home", label: t.home, icon: Home },
    { id: "profile", label: t.profile, icon: UserIcon },
    { id: "docs", label: t.docs, icon: FileText },
  ];

  return (
    <div className="dash-sidebar">
      <div className="dash-sidebar-header">
        <div className="dash-logo-icon">
          <Sprout size={20} color="var(--dash-accent)" />
        </div>
        <div>
          <p className="text-white font-bold text-sm">Krushi Mitra</p>
          <p className="text-xs" style={{ color: 'var(--dash-accent)' }}>{t.dash}</p>
        </div>
      </div>

      <nav className="dash-sidebar-nav">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`dash-nav-btn ${activeTab === id ? "active" : ""}`}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>

      <div style={{ padding: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <Link to="/chat" className="dash-btn-primary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', textDecoration: 'none', backgroundColor: 'var(--dash-accent)', color: 'var(--dash-primary-dark)' }}>
          <MessageCircle size={18} />
          {t.talk}
        </Link>

        <Link to="/sms" className="dash-btn-primary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', textDecoration: 'none', backgroundColor: 'rgba(255,255,255,0.12)', color: '#fff' }}>
          <Smartphone size={18} />
          SMS Assistant
        </Link>
        
        <button onClick={onLogout} className="dash-nav-btn" style={{ color: '#E8B4A0', justifyContent: 'center' }}>
          <LogOut size={18} />
          {t.out}
        </button>
      </div>
    </div>
  );
}

// --- 4. MAIN DASHBOARD COMPONENT ---
export default function FarmerDashboard({ onLogout, lang, setLang, userData, setUserData }) {
  const [activeTab, setActiveTab] = useState("home");
  const t = DASH_TEXT[lang] || DASH_TEXT.en;

  // Eligibility comes from the backend — one source of truth for all screens
  const [eligibilityResults, setEligibilityResults] = useState([]);
  const [eligLoading, setEligLoading]               = useState(false);
  const [eligError, setEligError]                   = useState(false);
  const [saveStatus, setSaveStatus]                 = useState("idle"); // "idle" | "saving" | "saved"

  const fetchEligibility = useCallback((profileToUse = userData, langToUse = lang) => {
    setEligLoading(true);
    setEligError(false);
    fetch(ELIGIBILITY_ENDPOINT, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ profile: profileToUse, lang: langToUse }),
    })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((data) => setEligibilityResults(data))
      .catch(() => { setEligError(true); setEligibilityResults([]); })
      .finally(() => setEligLoading(false));
  }, [userData, lang]);

  const handleSaveProfile = async () => {
    setSaveStatus("saving");
    const token = localStorage.getItem("krushi_token");
    if (token) {
      try {
        await fetch("http://localhost:8000/profile", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ profile: userData }),
        });
      } catch (err) {
        console.error("Failed to persist profile to database:", err);
      }
    }
    // Update backend eligibility immediately with current profile without navigating away
    fetchEligibility(userData, lang);
    setSaveStatus("saved");
    setTimeout(() => {
      setSaveStatus("idle");
    }, 4000);
  };

  // --- Document Upload State & Handlers ---
  const fileInputRef = useRef(null);
  const [selectedDocType, setSelectedDocType] = useState("doc3");
  const [uploadingDoc, setUploadingDoc] = useState(null);
  const [uploadFeedback, setUploadFeedback] = useState(null);

  const triggerDocUpload = (docType) => {
    setSelectedDocType(docType);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const currentDoc = selectedDocType;
    setUploadingDoc(currentDoc);
    setUploadFeedback(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("doc_type", currentDoc);

    const token = localStorage.getItem("krushi_token");

    try {
      const headers = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await fetch("http://localhost:8000/upload/document", {
        method: "POST",
        headers,
        body: formData,
      });

      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();

      if (data.success && data.document) {
        const updatedDocs = {
          ...(userData?.documents || {}),
          [currentDoc]: data.document,
        };
        const updatedUserData = {
          ...userData,
          documents: updatedDocs,
        };
        setUserData(updatedUserData);

        // Also persist to SQLite backend if user is authenticated
        if (token) {
          try {
            await fetch("http://localhost:8000/profile", {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ profile: updatedUserData }),
            });
          } catch (err) {
            console.error("Failed to sync profile after upload:", err);
          }
        }

        setUploadFeedback({
          type: "success",
          message: `${data.document.filename} ${t.uploadSuccess || "uploaded and saved successfully!"}`,
        });
      } else {
        throw new Error(data.message || "Upload failed");
      }
    } catch (err) {
      console.error("Document upload error:", err);
      setUploadFeedback({
        type: "error",
        message: "Failed to upload document. Please check file format and try again.",
      });
    } finally {
      setUploadingDoc(null);
      setTimeout(() => setUploadFeedback(null), 5000);
    }
  };


  // Automatically keep eligibility schemes synchronized whenever profile or language changes
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchEligibility(userData, lang);
    }, 300);
    return () => clearTimeout(timer);
  }, [userData, lang]);

  // Convenience: eligible subset for the count badge
  const eligibleSchemes = eligibilityResults.filter((s) => s.eligible);

  return (
    <div className="dashboard-wrapper animate-in fade-in duration-300 relative">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} onLogout={onLogout} t={t} />
      
      <div className="dash-main relative">
        {/* GLOBAL LANGUAGE TOGGLE + NOTIFICATION BELL */}
        <div className="absolute top-6 right-8 flex items-center gap-2 z-10">
          <NotificationBell lang={lang} profile={userData} />
          <div className="flex items-center bg-white rounded-full shadow-sm border border-gray-200 p-1">
            {["en", "hi", "mr"].map((code) => (
              <button 
                key={code} 
                onClick={() => setLang(code)} 
                className={`px-3 py-1 text-xs font-bold rounded-full transition-colors ${lang === code ? "bg-[#2C5F2D] text-white" : "text-gray-500 hover:bg-gray-100"}`}
              >
                {code === "en" ? "EN" : code === "hi" ? "हिं" : "मर"}
              </button>
            ))}
          </div>
        </div>

        {/* --- HOME TAB --- */}
        {activeTab === "home" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="dash-header">
              <h1 className="dash-title">{t.welcome}, {userData.name}!</h1>
              <p className="dash-subtitle">
                Profile match: {userData.landholding} ha • {userData.cropSeason} Season • {userData.primaryCrop}
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
              <div className="dash-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--dash-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>{t.weather}</p>
                  <p style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--dash-text)' }}>{userData.location}</p>
                  <p style={{ color: 'var(--dash-primary)', fontWeight: 600, fontSize: '0.9rem' }}>{userData.region} • 32°C</p>
                </div>
                <CloudSun size={42} color="#E8A33D" />
              </div>

              <div className="dash-card primary-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.25rem', opacity: 0.85 }}>{t.elig}</p>
                  <p style={{ fontSize: '1.5rem', fontWeight: 800 }}>{eligibleSchemes.length} Schemes</p>
                  <p style={{ fontSize: '0.85rem', opacity: 0.9 }}>Matched to your crops & income</p>
                </div>
                <Leaf size={42} color="var(--dash-accent)" />
              </div>

              <div className="dash-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--dash-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>{t.active}</p>
                  <p style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--dash-text)' }}>{userData.cropSeason} Cycle</p>
                  <p style={{ color: 'var(--dash-muted)', fontSize: '0.85rem' }}>{userData.primaryCrop}</p>
                </div>
                <Wheat size={40} color="var(--dash-primary)" />
              </div>
            </div>


            <h2 className="dash-title" style={{ fontSize: '1.3rem', marginBottom: '1rem' }}>
              {t.rec}
            </h2>

            {/* Backend unavailable banner */}
            {eligError && (
              <div className="dash-card" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem 1.25rem', borderColor: '#E8B4A0', backgroundColor: '#FDF3F0' }}>
                <AlertCircle size={20} color="#8B4A3D" />
                <div>
                  <p style={{ fontWeight: 700, color: '#8B4A3D', fontSize: '0.9rem' }}>Backend server unavailable</p>
                  <p style={{ fontSize: '0.8rem', color: '#8B4A3D', opacity: 0.8 }}>Start the API server: <code>uvicorn backend.main:app --port 8000</code></p>
                </div>
              </div>
            )}

            {/* Loading spinner */}
            {eligLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                <Loader2 size={28} className="animate-spin" color="var(--dash-primary)" />
              </div>
            )}

            {/* Eligible scheme cards */}
            {!eligLoading && !eligError && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {eligibleSchemes.map((scheme) => {
                  const badge = getStatusBadge(scheme.application_status);
                  return (
                  <div key={scheme.scheme_id} className="dash-card" style={{ padding: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                      <div style={{ padding: '0.5rem', backgroundColor: '#EAF3E4', borderRadius: '10px', marginTop: '0.1rem' }}>
                        <Check size={20} color="var(--dash-primary)" />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <p style={{ fontWeight: 800, color: 'var(--dash-text)', fontSize: '1.05rem' }}>{scheme.name}</p>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '6px', backgroundColor: '#EAF3E4', color: 'var(--dash-primary)' }}>
                            {scheme.category}
                          </span>
                          {/* Application status badge */}
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700,
                            padding: '0.18rem 0.55rem', borderRadius: '20px',
                            backgroundColor: badge.bg, color: badge.color,
                            border: `1px solid ${badge.border}`,
                            whiteSpace: 'nowrap',
                          }}>
                            {badge.emoji} {badge.label}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--dash-primary)', marginTop: '0.2rem' }}>
                          {scheme.benefit}
                        </p>
                        <p style={{ fontSize: '0.8rem', color: 'var(--dash-muted)', marginTop: '0.15rem' }}>
                          ✓ {scheme.note}
                        </p>
                        {/* Status note — only shown for non-open statuses */}
                        {scheme.application_status_note && scheme.application_status !== 'open' && (
                          <p style={{ fontSize: '0.75rem', color: badge.color, marginTop: '0.25rem', fontStyle: 'italic' }}>
                            {scheme.application_status_note}
                          </p>
                        )}
                      </div>
                    </div>

                    <Link to="/chat" style={{ textDecoration: 'none' }}>
                      <button className="dash-btn-primary" style={{ fontSize: '0.8rem', padding: '0.45rem 0.9rem' }}>
                        {t.ask}
                      </button>
                    </Link>
                  </div>
                  );
                })}

                {eligibleSchemes.length === 0 && eligibilityResults.length > 0 && (
                  <div className="dash-card" style={{ textAlign: 'center', padding: '2rem' }}>
                    <p style={{ color: 'var(--dash-muted)' }}>No schemes match your current profile. Update your profile or consult the chatbot.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}


        {/* --- PERSONALIZATION TAB --- */}
        {activeTab === "profile" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ maxWidth: '860px' }}>
            <div className="dash-header">
              <h2 className="dash-title">{t.persTitle}</h2>
              <p className="dash-subtitle">{t.persSub}</p>
            </div>

            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              
              {/* SECTION 1 */}
              <div>
                <p style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--dash-primary-dark)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', borderBottom: '1px solid var(--dash-border)', paddingBottom: '0.5rem' }}>
                  {t.sec1}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                  <div className="dash-input-group">
                    <label>{t.nameLabel}</label>
                    <input type="text" value={userData.name} onChange={(e) => setUserData({ ...userData, name: e.target.value })} className="dash-input" />
                  </div>
                  <div className="dash-input-group">
                    <label>{t.langLabel}</label>
                    <select value={userData.language} onChange={(e) => setUserData({ ...userData, language: e.target.value })} className="dash-input">
                      <option>English</option>
                      <option>Marathi</option>
                      <option>Hindi</option>
                    </select>
                  </div>
                  <div className="dash-input-group">
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{t.phoneLabel}</span>
                      <span style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 600 }}>
                        {userData.phone ? `📱 ${t.phoneLinked}` : ""}
                      </span>
                    </label>
                    <input 
                      type="tel" 
                      value={userData.phone || ""} 
                      onChange={(e) => setUserData({ ...userData, phone: e.target.value })} 
                      placeholder="10-digit mobile number (e.g. 9876543210)"
                      className="dash-input" 
                    />
                  </div>
                  <div className="dash-input-group">
                    <label>{t.landLabel}</label>
                    <input type="number" step="0.1" min="0" value={userData.landholding} onChange={(e) => setUserData({ ...userData, landholding: e.target.value })} className="dash-input" />
                  </div>
                  <div className="dash-input-group">
                    <label>{t.regLabel}</label>
                    <select value={userData.region} onChange={(e) => setUserData({ ...userData, region: e.target.value })} className="dash-input">
                      {userData.region && ![
                        "Marathwada", "Vidarbha", "Western Maharashtra", "North Maharashtra (Khandesh)", "Konkan"
                      ].includes(userData.region) && (
                        <option value={userData.region}>{userData.region}</option>
                      )}
                      <option>Marathwada</option>
                      <option>Vidarbha</option>
                      <option>Western Maharashtra</option>
                      <option>North Maharashtra (Khandesh)</option>
                      <option>Konkan</option>
                    </select>
                  </div>
                  <div className="dash-input-group">
                    <label>{t.catLabel}</label>
                    <select value={userData.category} onChange={(e) => setUserData({ ...userData, category: e.target.value })} className="dash-input">
                      {userData.category && !["General", "OBC", "SC", "ST"].includes(userData.category) && (
                        <option value={userData.category}>{userData.category}</option>
                      )}
                      <option>General</option>
                      <option>OBC</option>
                      <option>SC</option>
                      <option>ST</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 2 */}
              <div>
                <p style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--dash-primary-dark)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', borderBottom: '1px solid var(--dash-border)', paddingBottom: '0.5rem' }}>
                  {t.sec2}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                  <div className="dash-input-group">
                    <label>{t.cropLabel}</label>
                    <select value={userData.cropSeason} onChange={(e) => setUserData({ ...userData, cropSeason: e.target.value })} className="dash-input">
                      {userData.cropSeason && !["Kharif", "Rabi", "Annual Commercial", "Summer"].includes(userData.cropSeason) && (
                        <option value={userData.cropSeason}>{userData.cropSeason}</option>
                      )}
                      <option>Kharif</option>
                      <option>Rabi</option>
                      <option>Annual Commercial</option>
                      <option>Summer</option>
                    </select>
                  </div>
                  <div className="dash-input-group">
                    <label>{t.primCropLabel}</label>
                    <select value={userData.primaryCrop} onChange={(e) => setUserData({ ...userData, primaryCrop: e.target.value })} className="dash-input">
                      {/* Dynamically ensure current crop from WhatsApp / DB is an option */}
                      {userData.primaryCrop && ![
                        "Cotton & Soybean", "Wheat", "Soybean", "Cotton",
                        "Wheat & Gram", "Food Grains & Oilseeds",
                        "Horticulture & Fruits", "Sugarcane (Commercial)",
                        "Vegetables & Pulses", "Rice / Paddy", "Maize / Corn",
                        "Pulses / Gram", "Onion / Vegetables"
                      ].includes(userData.primaryCrop) && (
                        <option value={userData.primaryCrop}>{userData.primaryCrop}</option>
                      )}
                      <option value="Wheat">Wheat</option>
                      <option value="Cotton & Soybean">Cotton & Soybean</option>
                      <option value="Soybean">Soybean</option>
                      <option value="Cotton">Cotton</option>
                      <option value="Wheat & Gram">Wheat & Gram</option>
                      <option value="Food Grains & Oilseeds">Food Grains & Oilseeds</option>
                      <option value="Horticulture & Fruits">Horticulture & Fruits</option>
                      <option value="Sugarcane (Commercial)">Sugarcane (Commercial)</option>
                      <option value="Vegetables & Pulses">Vegetables & Pulses</option>
                      <option value="Rice / Paddy">Rice / Paddy</option>
                      <option value="Maize / Corn">Maize / Corn</option>
                      <option value="Pulses / Gram">Pulses / Gram</option>
                      <option value="Onion / Vegetables">Onion / Vegetables</option>
                    </select>
                  </div>
                  <div className="dash-input-group">
                    <label>{t.orgLabel}</label>
                    <select value={userData.isOrganic} onChange={(e) => setUserData({ ...userData, isOrganic: e.target.value })} className="dash-input">
                      <option value="No">No (Conventional)</option>
                      <option value="Yes">Yes (Organic)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 3 */}
              <div>
                <p style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--dash-primary-dark)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', borderBottom: '1px solid var(--dash-border)', paddingBottom: '0.5rem' }}>
                  {t.sec3}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                  <div className="dash-input-group">
                    <label>{t.incLabel}</label>
                    <input 
                      type="number" step="5000" 
                      value={userData.annualIncome} 
                      onChange={(e) => setUserData({ ...userData, annualIncome: e.target.value })} 
                      className="dash-input" 
                    />
                  </div>
                  <div className="dash-input-group">
                    <label>{t.taxLabel}</label>
                    <select value={userData.isTaxPayer} onChange={(e) => setUserData({ ...userData, isTaxPayer: e.target.value })} className="dash-input">
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>
                  <div className="dash-input-group">
                    <label>{t.loanLabel}</label>
                    <select value={userData.hasOutstandingLoan} onChange={(e) => setUserData({ ...userData, hasOutstandingLoan: e.target.value })} className="dash-input">
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <button
                  onClick={handleSaveProfile}
                  disabled={saveStatus === "saving"}
                  className="dash-btn-primary"
                  style={{
                    width: '100%',
                    padding: '0.85rem',
                    fontSize: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    opacity: saveStatus === "saving" ? 0.75 : 1,
                    cursor: saveStatus === "saving" ? "not-allowed" : "pointer"
                  }}
                >
                  {saveStatus === "saving" ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      <span>Updating schemes...</span>
                    </>
                  ) : (
                    <>
                      <Check size={18} />
                      <span>{t.saveBtn}</span>
                    </>
                  )}
                </button>

                {saveStatus === "saved" && (
                  <div
                    role="status"
                    className="animate-in fade-in slide-in-from-top-2 duration-300"
                    style={{
                      padding: '0.75rem 1rem',
                      background: '#EAF3E4',
                      border: '1px solid #C2E0B2',
                      borderRadius: '8px',
                      color: '#2C5F2D',
                      fontSize: '0.9rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      fontWeight: 600
                    }}
                  >
                    <CheckCircle2 size={18} color="#2C5F2D" />
                    <span>{t.saveSuccess || "Profile saved! Recommended schemes on Home tab have been updated."}</span>
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* --- DOCUMENTS TAB --- */}
        {activeTab === "docs" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ maxWidth: '860px' }}>
            {/* Hidden native file input triggered by upload buttons */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              style={{ display: "none" }}
            />

            <div className="dash-header">
              <h2 className="dash-title">{t.docTitle}</h2>
              <p className="dash-subtitle">{t.docSub}</p>
            </div>

            {uploadFeedback && (
              <div
                role="status"
                className="animate-in fade-in slide-in-from-top-2 duration-300"
                style={{
                  padding: '0.85rem 1.25rem',
                  marginBottom: '1.25rem',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  background: uploadFeedback.type === 'success' ? '#EAF3E4' : '#FDE8E8',
                  color: uploadFeedback.type === 'success' ? '#2C5F2D' : '#9B2C2C',
                  border: `1px solid ${uploadFeedback.type === 'success' ? '#C2E0B2' : '#FEB2B2'}`
                }}
              >
                {uploadFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                <span>{uploadFeedback.message}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* DOCUMENT 1: 7/12 & 8A Extract */}
              <div className="dash-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ padding: '0.5rem', backgroundColor: '#EAF3E4', borderRadius: '10px' }}>
                    <CheckCircle2 size={24} color="var(--dash-primary)" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <p style={{ fontWeight: 700, color: 'var(--dash-text)' }}>{t.doc1Name}</p>
                      {userData?.documents?.doc1 && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, background: '#EAF3E4', color: 'var(--dash-primary)', padding: '2px 8px', borderRadius: '12px' }}>
                          ✓ {t.uploadedBadge || "Verified"}
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--dash-muted)', marginTop: '2px' }}>
                      {userData?.documents?.doc1 ? (
                        <>📎 {userData.documents.doc1.filename} ({userData.documents.doc1.size_kb} KB) • {userData.documents.doc1.uploaded_at}</>
                      ) : (
                        t.doc1Desc
                      )}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {userData?.documents?.doc1 ? (
                    <>
                      <a
                        href={userData.documents.doc1.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--dash-primary)', fontWeight: 700, textDecoration: 'none', fontSize: '0.85rem' }}
                      >
                        <ExternalLink size={15} /> {t.viewDoc || "View Document"}
                      </a>
                      <button
                        onClick={() => triggerDocUpload("doc1")}
                        disabled={uploadingDoc === "doc1"}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: '1px solid #d1d5db', color: '#4b5563', padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {uploadingDoc === "doc1" ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                        {uploadingDoc === "doc1" ? t.uploading : (t.reuploadBtn || "Replace")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => alert("7/12 Land Record: Verified via MahaDBT / Bhulekh Portal (Record ID: MH-CHH-2026-88412).")}
                        style={{ background: 'none', border: 'none', color: 'var(--dash-primary)', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {t.viewRec}
                      </button>
                      <button
                        onClick={() => triggerDocUpload("doc1")}
                        disabled={uploadingDoc === "doc1"}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: '1px solid #d1d5db', color: '#4b5563', padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {uploadingDoc === "doc1" ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                        {uploadingDoc === "doc1" ? t.uploading : "Upload Copy"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* DOCUMENT 2: Identity Proof */}
              <div className="dash-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ padding: '0.5rem', backgroundColor: '#EAF3E4', borderRadius: '10px' }}>
                    <CheckCircle2 size={24} color="var(--dash-primary)" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <p style={{ fontWeight: 700, color: 'var(--dash-text)' }}>{t.doc2Name}</p>
                      {userData?.documents?.doc2 && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, background: '#EAF3E4', color: 'var(--dash-primary)', padding: '2px 8px', borderRadius: '12px' }}>
                          ✓ {t.uploadedBadge || "Verified"}
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--dash-muted)', marginTop: '2px' }}>
                      {userData?.documents?.doc2 ? (
                        <>📎 {userData.documents.doc2.filename} ({userData.documents.doc2.size_kb} KB) • {userData.documents.doc2.uploaded_at}</>
                      ) : (
                        t.doc2Desc
                      )}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {userData?.documents?.doc2 ? (
                    <>
                      <a
                        href={userData.documents.doc2.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--dash-primary)', fontWeight: 700, textDecoration: 'none', fontSize: '0.85rem' }}
                      >
                        <ExternalLink size={15} /> {t.viewDoc || "View Document"}
                      </a>
                      <button
                        onClick={() => triggerDocUpload("doc2")}
                        disabled={uploadingDoc === "doc2"}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: '1px solid #d1d5db', color: '#4b5563', padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {uploadingDoc === "doc2" ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                        {uploadingDoc === "doc2" ? t.uploading : (t.reuploadBtn || "Replace")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => alert("Identity Proof: Aadhaar DBT auto-linked with Farmer ID: MH-UID-77492.")}
                        style={{ background: 'none', border: 'none', color: 'var(--dash-primary)', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {t.viewDet}
                      </button>
                      <button
                        onClick={() => triggerDocUpload("doc2")}
                        disabled={uploadingDoc === "doc2"}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: '1px solid #d1d5db', color: '#4b5563', padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {uploadingDoc === "doc2" ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                        {uploadingDoc === "doc2" ? t.uploading : "Upload Copy"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* DOCUMENT 3: Bank Passbook / Sowing Certificate (LIVE UPLOAD BUTTON) */}
              {userData?.documents?.doc3 ? (
                <div
                  className="dash-card animate-in fade-in duration-300"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1.25rem',
                    borderColor: '#C2E0B2',
                    backgroundColor: '#F6FAF4'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ padding: '0.5rem', backgroundColor: '#EAF3E4', borderRadius: '10px' }}>
                      <CheckCircle2 size={24} color="var(--dash-primary)" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <p style={{ fontWeight: 700, color: 'var(--dash-text)' }}>{t.doc3Name}</p>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, background: '#EAF3E4', color: 'var(--dash-primary)', padding: '2px 8px', borderRadius: '12px' }}>
                          ✓ {t.uploadedBadge || "Uploaded & Verified"}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--dash-muted)', marginTop: '2px' }}>
                        📎 {userData.documents.doc3.filename} ({userData.documents.doc3.size_kb} KB) • {userData.documents.doc3.uploaded_at}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <a
                      href={userData.documents.doc3.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.5rem 0.9rem',
                        borderRadius: '6px',
                        backgroundColor: '#fff',
                        border: '1px solid #C2E0B2',
                        color: 'var(--dash-primary)',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        textDecoration: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <ExternalLink size={15} /> {t.viewDoc || "View Document"}
                    </a>
                    <button
                      onClick={() => triggerDocUpload("doc3")}
                      disabled={uploadingDoc === "doc3"}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        background: 'none',
                        border: '1px solid #d1d5db',
                        color: '#4b5563',
                        padding: '0.5rem 0.9rem',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {uploadingDoc === "doc3" ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                      {uploadingDoc === "doc3" ? t.uploading : (t.reuploadBtn || "Replace File")}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="dash-card animate-in fade-in duration-300"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1.25rem',
                    borderColor: 'var(--dash-danger)',
                    backgroundColor: 'var(--dash-danger-bg)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ padding: '0.5rem', backgroundColor: '#fff', borderRadius: '10px' }}>
                      <AlertCircle size={24} color="var(--dash-danger)" />
                    </div>
                    <div>
                      <p style={{ fontWeight: 700, color: 'var(--dash-danger)' }}>{t.doc3Name}</p>
                      <p style={{ fontSize: '0.85rem', color: 'var(--dash-danger)', opacity: 0.85 }}>{t.doc3Desc}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => triggerDocUpload("doc3")}
                    disabled={uploadingDoc === "doc3"}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      background: 'var(--dash-danger)',
                      color: 'white',
                      border: 'none',
                      padding: '0.6rem 1.15rem',
                      borderRadius: '8px',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      cursor: uploadingDoc === "doc3" ? 'not-allowed' : 'pointer',
                      opacity: uploadingDoc === "doc3" ? 0.75 : 1,
                      boxShadow: '0 2px 4px rgba(220, 38, 38, 0.2)'
                    }}
                  >
                    {uploadingDoc === "doc3" ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>{t.uploading || "Uploading..."}</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={16} />
                        <span>{t.uploadBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* ANY ADDITIONAL UPLOADED DOCUMENTS */}
              {userData?.documents && Object.entries(userData.documents).filter(([k]) => !['doc1', 'doc2', 'doc3'].includes(k)).map(([docKey, docInfo]) => (
                <div
                  key={docKey}
                  className="dash-card animate-in fade-in duration-300"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '1.25rem',
                    borderColor: '#C2E0B2',
                    backgroundColor: '#F6FAF4'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ padding: '0.5rem', backgroundColor: '#EAF3E4', borderRadius: '10px' }}>
                      <CheckCircle2 size={24} color="var(--dash-primary)" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <p style={{ fontWeight: 700, color: 'var(--dash-text)' }}>{docInfo.filename}</p>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, background: '#EAF3E4', color: 'var(--dash-primary)', padding: '2px 8px', borderRadius: '12px' }}>
                          ✓ {t.uploadedBadge || "Uploaded"}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--dash-muted)', marginTop: '2px' }}>
                        📎 {docInfo.size_kb} KB • Uploaded on {docInfo.uploaded_at}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <a
                      href={docInfo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.45rem 0.85rem',
                        borderRadius: '6px',
                        backgroundColor: '#fff',
                        border: '1px solid #C2E0B2',
                        color: 'var(--dash-primary)',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        textDecoration: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <ExternalLink size={15} /> {t.viewDoc || "View Document"}
                    </a>
                  </div>
                </div>
              ))}

              {/* UPLOAD ADDITIONAL DOCUMENT BUTTON */}
              <div
                onClick={() => triggerDocUpload(`extra_${Date.now()}`)}
                className="dash-card hover:bg-green-50 transition-colors"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem',
                  border: '2px dashed #C2E0B2',
                  backgroundColor: '#FAFDF9',
                  cursor: 'pointer',
                  borderRadius: '12px',
                  gap: '0.6rem',
                  marginTop: '0.5rem'
                }}
              >
                <Plus size={18} color="var(--dash-primary)" />
                <span style={{ fontWeight: 600, color: 'var(--dash-primary)', fontSize: '0.95rem' }}>
                  {t.uploadExtra}
                </span>
              </div>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
import { useEffect, useState } from "react";
import { HashRouter as Router, Routes, Route } from "react-router-dom";
import axios from "axios";
import "./App.css";

import LandingPage from "./components/LandingPage";
import ForgotPassword from "./pages/ForgetPassowrd";
import Dashboard from "./components/Dashboard";
import CourseIntro from "./components/CourseIntro";
import LoginPanel from "./components/Login";
import MyNotes from "./pages/MyNotes";
import LiveRoom from "./pages/LiveRoom";
import LiveClassTest from "./pages/LiveClassTest";
import StudentManagement from "./pages/StudentManagement";
import BatchClasses from "./pages/BatchClasses";

function App() {
  const [msg, setMsg] = useState("");

  useEffect(() => {
    axios
      // .get("https://sangeetalaya.onrender.com")
      .get("http://localhost:5000") //Development url (Divyanshu Anand 11/12/2026)(Several time change of dev url has beeen found do not commit it again.)
      .then((res) => setMsg(res.data))
      .catch((err) => console.log(err));
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/course/:id" element={<CourseIntro />} />
        <Route path="/my-notes" element={<MyNotes />} />
        <Route path="/student-management" element={<StudentManagement />} />
        <Route path="/live/:id" element={<LiveRoom />} />
        <Route path="/live-test" element={<LiveClassTest />} />
        <Route path="/batches" element={<BatchClasses />} />
      </Routes>
    </Router>
  );
}

export default App;
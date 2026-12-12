
import React from "react";
import LiveClassCard from "../components/LiveClassCard";

export default function LiveClassTest() {
  const user = JSON.parse(localStorage.getItem("user") || "null");

  if (!user) {
    return <h2>Please login first</h2>;
  }

  return (
    <div style={{
      padding: "30px",
      maxWidth: "900px",
      margin: "auto"
    }}>
      <h1>Live Class Testing</h1>

      <p>
        Role: <strong>{user.role}</strong>
      </p>

      <LiveClassCard user={user} />
    </div>
  );
}

import { useState } from "react";

export default function Editor({ setCharName, setCharPath }) {
  const [newName, setNewName] = useState("");
  const [newCharacter, setNewCharacter] = useState("");

  function saveToBlockchain() {
    console.log(newName, newCharacter);
    localStorage.setItem("charName", newName);
    localStorage.setItem("charPath", newCharacter);
    alert(
      "data should be saved on blockchain. Wait a few minutes and reload the page..."
    );
  }
  return (
    // <div className="absolute z-50 flex justify-center flex-col items-center h-screen p-48  border-8 border-white-400">
    <div className="absolute z-50 flex flex-col items-center transform p-4 border-4 border-black bg-yellow-400 top-60 left-60">
      <label className="dark:text-black text-xl p-2">Nickname</label>
      <div>
        <input
          onChange={(e) => {
            let newName = e.target.value;
            console.log("newName: ", newName);
            setNewName(newName);
            setCharName(newName);
          }}
          placeholder="nickname"
          defaultValue={localStorage.getItem("charName")}
        ></input>
      </div>

      <label className="dark:text-black text-xl p-2">Avatar</label>
      <div className="flex">
        <img
          className="hover:border-8 hover:border-emerald-400 w-32 h-32"
          src="https://ekza.io/ipfs/QmewF8i12WbCrH6Jj3uBeE26PkH4cLvPqzgxCdmKMP6PcR"
          onClick={() => {
            const path = "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs";
            setCharPath(path);
            setNewCharacter(path);
          }}
        ></img>
        <img
          className="hover:border-8 hover:border-emerald-400 w-32 h-32"
          src="https://ekza.io/ipfs/QmVJ5qPRQiWUSt9JvXC4xngupaQSAN4AdA9xyovvYUUDkL"
          onClick={() => {
            const path = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN";
            setCharPath(path);
            setNewCharacter(path);
          }}
        ></img>
      </div>
      <button
        onClick={() => {
          setCharName(localStorage.getItem("charName"));
          setCharPath(localStorage.getItem("charPath"));
        }}
        className="m-2 px-4 py-2 font-semibold text-sm bg-sky-500 text-white rounded-none shadow-sm"
      >
        reset
      </button>
      <button
        onClick={saveToBlockchain}
        className="m-2 px-4 py-2 font-semibold text-sm bg-sky-500 text-white rounded-none shadow-sm"
      >
        Save Changes
      </button>
    </div>
  );
}

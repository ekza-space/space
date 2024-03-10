import { useEffect, useRef, useState } from "react";
import { instantiate, updateProfile } from "../../utils/flow";
import { useSigningClient } from "../../wallets/keplr";

export default function Editor({ setCharName, setCharPath, setShowEditor }) {
  const { signingClient } = useSigningClient();
  const [newName, setNewName] = useState("");
  const [newCharacter, setNewCharacter] = useState("");
  const windowRef = useRef(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (windowRef.current) {
      const { innerWidth } = window;
      const elemWidth = windowRef.current.offsetWidth;
      const x = innerWidth - elemWidth - 100;
      const y = 100;
      setPosition({ x, y });
    }
  }, []);

  const dragStart = (e) => {
    const element = e.currentTarget;
    element.addEventListener("mousemove", dragMove);
    element.addEventListener("mouseup", dragEnd);
  };

  const dragMove = (e) => {
    const newPosition = { x: e.clientX - 200, y: e.clientY - 50 };
    setPosition(newPosition);
  };

  const dragEnd = (e) => {
    const element = e.currentTarget;
    element.removeEventListener("mousemove", dragMove);
    element.removeEventListener("mouseup", dragEnd);
  };

  async function saveToFlowBlockchain() {
    let storedName = localStorage.getItem("charName");
    let storedAvatar = localStorage.getItem("charPath");

    if (!storedName && !storedAvatar) {
      instantiate(newName, newCharacter).then((response) => {
        console.log("resoonse");
        setCharName(newName);
        localStorage.setItem("charName", newName);
        localStorage.setItem("charPath", newCharacter);
      });
    } else {
      let response = await updateProfile(newName, newCharacter);
      console.log("update response: ", response);
      console.log(newName, newCharacter);

      localStorage.setItem("charName", newName);
      localStorage.setItem("charPath", newCharacter);
    }

    setShowEditor(false);
  }

  async function saveToArchway() {
    if (!signingClient) {
      alert("login to be able to store your settings");
    }
    console.log(
      "TODO: save to Archway blockchain user smart contract. still dont have avatar smart contract..."
    );
    alert("not implemented yet...");
  }
  return (
    <div
      onMouseDown={dragStart}
      ref={windowRef}
      className="absolute z-50 flex flex-col items-center  border-4 border-black bg-yellow-400"
      style={{ top: position.y, left: position.x, userSelect: "none" }}
    >
      <div className="w-full bg-emerald-500 flex justify-between items-center cursor-move">
        <button
          onClick={() => {
            setShowEditor(false);
          }}
          className="p-1 text-black focus:outline-none"
        >
          X
        </button>
      </div>
      <div className="p-2">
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
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              const path = "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs";
              setCharPath(path);
              setNewCharacter(path);
              console.log("Wang design was selected...");
            }}
          ></img>
          <img
            className="hover:border-8 hover:border-emerald-400 w-32 h-32"
            src="https://ekza.io/ipfs/QmP1b8CgdfDCioH1L5FqmpWTugrQk28oJYEsF8bxA7Tgfn"
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              const path = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN";
              setCharPath(path);
              setNewCharacter(path);
              console.log("Toka design was selected...");
            }}
          ></img>
        </div>
        <button
          onClick={() => {
            setCharName(localStorage.getItem("charName"));
            setCharPath(localStorage.getItem("charPath"));
          }}
          className="m-2 px-4 py-2 font-semibold text-sm bg-emerald-500 text-white rounded-none shadow-sm"
        >
          reset
        </button>
        <button
          onClick={saveToArchway}
          className="m-2 px-4 py-2 font-semibold text-sm bg-emerald-500 text-white rounded-none shadow-sm"
        >
          Save Changes
        </button>
      </div>
    </div>
  );
}

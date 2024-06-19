import { useEffect, useRef, useState } from "react";
import { instantiate, updateProfile } from "../../utils/flow";
import { useSigningClient } from "../../wallets/keplr";

const IDENTITY_CONTRACT = process.env.IDENTITY_CONTRACT;
console.log("IDENTITY_CONTRACT: ", IDENTITY_CONTRACT);

export default function Editor({ setCharName, setCharPath, setShowEditor }) {
  const { signingClient, walletAddress } = useSigningClient();
  const [newName, setNewName] = useState("undefined");
  const [newCharacter, setNewCharacter] = useState("undefined");
  const [about, setAbout] = useState("undefined");
  const [avatar, setAvatar] = useState("undefined");
  const [pic, setPic] = useState("undefined");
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

  async function saveToArchway() {
    if (!signingClient) {
      alert("login to be able to store your settings");
      return;
    }

    let address = walletAddress;
    const identityData = {
      about,
      address,
      avatar,
      name: newName,
      pic,
    };

    console.log("identity data: ", identityData);

    try {
      await signingClient.execute(
        walletAddress,
        IDENTITY_CONTRACT,
        {
          update_metadata: { identity_data: identityData },
        },
        "auto"
      );
      alert("Profile updated successfully");
    } catch (error) {
      console.error("Error updating profile:", error);
      alert("Failed to update profile");
    }
  }

  return (
    <div
      onMouseDown={dragStart}
      ref={windowRef}
      className="absolute z-50 flex flex-col items-center border-4 border-black bg-gray-100"
      style={{ top: position.y, left: position.x, userSelect: "none" }}
    >
      <div className="w-full bg-gray-200 flex justify-between items-center cursor-move">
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

        <label className="dark:text-black text-xl p-2">About</label>
        <div>
          <textarea
            onChange={(e) => setAbout(e.target.value)}
            placeholder="about"
            value={about}
          ></textarea>
        </div>

        <label className="dark:text-black text-xl p-2">Avatar</label>
        <div className="flex">
          {/* TODO: query this from STELLAR smart contracts */}
          <img
            className="hover:border-8 hover:border-emerald-400 w-32 h-32"
            src="https://ekza.io/ipfs/QmewF8i12WbCrH6Jj3uBeE26PkH4cLvPqzgxCdmKMP6PcR"
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              const ipfs3DModelPath =
                "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs";
              setCharPath(ipfs3DModelPath);
              setNewCharacter(ipfs3DModelPath);
              setAvatar(ipfs3DModelPath);
              console.log("Wang design was selected...");
            }}
          ></img>
          <img
            className="hover:border-8 hover:border-emerald-400 w-32 h-32"
            src="https://ekza.io/ipfs/QmP1b8CgdfDCioH1L5FqmpWTugrQk28oJYEsF8bxA7Tgfn"
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              const ipfs3DModelPath =
                "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN";
              setCharPath(ipfs3DModelPath);
              setNewCharacter(ipfs3DModelPath);
              setAvatar(ipfs3DModelPath);
              console.log("Toka design was selected...");
            }}
          ></img>
        </div>

        {/* <label className="dark:text-black text-xl p-2">Profile Picture</label>
        <div>
          <input
            onChange={(e) => setPic(e.target.value)}
            placeholder="IPFS link to profile picture"
            value={pic}
          ></input>
        </div> */}

        <button
          onClick={() => {
            setCharName(localStorage.getItem("charName"));
            setCharPath(localStorage.getItem("charPath"));
            setAbout("");
            setAvatar("");
            setPic("");
          }}
          className="m-2 px-4 py-2 font-semibold text-sm bg-emerald-500 text-white rounded-none shadow-sm"
        >
          Reset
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

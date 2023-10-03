export default function Editor({ setName, setAvatar }) {
  return (
    // <div className="absolute z-50 flex justify-center flex-col items-center h-screen p-48  border-8 border-white-400">
    <div className="absolute z-50 flex flex-col items-center transform p-4 border-4 border-black bg-yellow-400 top-60 left-60">
      <label className="dark:text-black text-xl p-2">Nickname</label>
      <div>
        <input placeholder="nickname"></input>
      </div>

      <label className="dark:text-black text-xl p-2">Avatar</label>
      <div className="flex">
        <img
          className="hover:border-8 hover:border-emerald-400 w-32 h-32"
          src="https://ekza.io/ipfs/QmewF8i12WbCrH6Jj3uBeE26PkH4cLvPqzgxCdmKMP6PcR"
        ></img>
        <img
          className="hover:border-8 hover:border-emerald-400 w-32 h-32"
          src="https://ekza.io/ipfs/QmVJ5qPRQiWUSt9JvXC4xngupaQSAN4AdA9xyovvYUUDkL"
        ></img>
      </div>
      <button className="m-2 px-4 py-2 font-semibold text-sm bg-sky-500 text-white rounded-none shadow-sm">
        Save Changes
      </button>
    </div>
  );
}

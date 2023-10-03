export default function Header({ setShowEditor }) {
  return (
    <header className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-100">
      <div className="flex items-center justify-between">
        {/* LOGO */}
        <h1 className="p-4 pl-8 text-4xl font-audiowide dark:text-white">
          ekza space
        </h1>

        {/* MENU */}
        <div className="p-4 pr-8">
          <p
            onClick={() => {
              setShowEditor((value) => !value);
            }}
            className="text-xl hover:cursor-pointer dark:text-white"
          >
            config
          </p>
        </div>
      </div>
    </header>
  );
}

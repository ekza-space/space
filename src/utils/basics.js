import { getUserProfile } from "./flow";

export function defineColor() {
  const date = new Date();
  const hours = date.getHours();
  let value;

  if (hours >= 19 || hours <= 7) {
    // NIGHT - black
    console.log("set theme dark");
    value = 0;
    localStorage.setItem("day", false);
    document.body.classList.add("dark");
  } else if (hours >= 8) {
    // DAY - white
    console.log("set theme day");
    value = 255;
    localStorage.setItem("day", true);
    document.body.classList.remove("dark");
  }

  return value;
}

export function getRGBColor() {
  let value = defineColor();
  return `rgb(${value}, ${value}, ${value})`;
}

export function getAndSetUserFlow(user, setCharName, setCharPath) {
  getUserProfile(user)
    .then((r) => {
      console.log("got response: ", r);
      if (!r) return;
      console.log("response: ", r);
      let name = r.nickname;
      let path = r.avatarUrl;

      localStorage.setItem("charName", name);
      localStorage.setItem("charPath", path);
      setCharName(name);
      setCharPath(path);
      console.log("char name and path: ", name, path);

      // models example for development
      // let path = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN"; // toka
      // let path = "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs"; // wotori
    })
    .catch((error) => {
      console.error("An error occurred: ", error);
      localStorage.setItem("charName", "");
      localStorage.setItem("charPath", "");
      setCharName(user?.addr);
      setCharPath("");
      // contract was not initiated by user...
    });
}

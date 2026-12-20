import { BrowserRouter } from "react-router-dom";
import { root } from "./root";
import GuestApp from "./features/guest/GuestApp";

root.render(<BrowserRouter><GuestApp /></BrowserRouter>);

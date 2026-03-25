import { ipfsGatewayUrl } from "./utils/ipfsGateway";

const MOCK_PIC = ipfsGatewayUrl("QmWTvKbPeWDwNQMFgbmWzciq7NNcwsQcBgV5jLNNhPNwF6");

export const users_data = [
  {
    pic: MOCK_PIC,
    name: "User 1",
    location: "Location 1",
    audio: "/audio1.mp3",
  },
  {
    pic: MOCK_PIC,
    name: "User 2",
    location: "Location 1",
    audio: "/audio1.mp3",
  },
  {
    pic: MOCK_PIC,
    name: "User 3",
    location: "Location 1",
    audio: "/audio1.mp3",
  },
  {
    pic: MOCK_PIC,
    name: "User 4",
    location: "Location 1",
    audio: "/audio1.mp3",
  },
];

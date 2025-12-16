import React, { useRef, useState, useEffect } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import PlaneAvatar from "./PlaneAvatar";
import { users_data } from "../../users_data";

// @ts-nocheck

export default function PlaneGroup() {
  const groupRef = useRef(null);
  const [planes, setPlanes] = useState([]);

  // Fallback texture for mock users
  const defaultTextureUrl =
    "https://ekza.io/ipfs/QmWTvKbPeWDwNQMFgbmWzciq7NNcwsQcBgV5jLNNhPNwF6";

  useEffect(() => {
    const mockedUsers = users_data.map((u, index) => ({
      publicKey: `MOCK_USER_${index}`,
      name: u.name,
      location: u.location,
      pic: u.pic,
      profile: {
        nickname: u.name,
      },
    }));

    const initialPlanes = mockedUsers.map((user, index) => {
      const imgUrl =
        user.pic && user.pic.startsWith("http")
          ? user.pic
          : defaultTextureUrl;
      return {
        id: index,
        position: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4
        ),
        textureUrl: imgUrl,
        user,
      };
    });

    setPlanes(initialPlanes);
  }, []);

  useFrame(() => {
    const rotationSpeed = 0.0001;
    if (groupRef.current) {
      groupRef.current.rotation.x -= rotationSpeed;
      groupRef.current.rotation.y -= rotationSpeed;
    }
  });

  return (
    <group ref={groupRef}>
      {planes.map((plane) => (
        <PlaneAvatar
          key={plane.id}
          position={plane.position}
          textureUrl={plane.textureUrl}
          user={plane.user}
          onClick={() => console.log("Plane clicked", plane.user?.name)}
        />
      ))}
    </group>
  );
}


import React, { useRef, useState, useEffect } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import PlaneAvatar from "./PlaneAvatar";
import { users_data } from "../../users_data";

type MockUser = {
  publicKey: string;
  name: string;
  location: string;
  pic: string;
  profile: {
    nickname: string;
    description: string;
    pic: string;
    avatar: string;
    websiteLink: string;
    twitterLink: string;
    email: string;
    following: string[];
    owner: null;
  };
};

export type AvatarPlane = {
  id: number;
  position: THREE.Vector3;
  textureUrl: string;
  user: MockUser;
};

export default function PlaneGroup() {
  const groupRef = useRef<THREE.Group>(null);
  const [planes, setPlanes] = useState<AvatarPlane[]>([]);
  const { raycaster, mouse, camera } = useThree();

  const defaultTextureUrl = "/image1.png";

  useEffect(() => {
    const mockedUsers: MockUser[] = users_data.map((u, index) => ({
      publicKey: `MOCK_USER_${index}`,
      name: u.name,
      location: u.location,
      pic: u.pic,
      profile: {
        nickname: u.name,
        description: u.location,
        pic: u.pic,
        avatar: "",
        websiteLink: "",
        twitterLink: "",
        email: "",
        following: [],
        owner: null,
      },
    }));

    const initialPlanes = mockedUsers.map((user, index) => {
      const isValidPic =
        user.pic &&
        (user.pic.startsWith("http") || user.pic.startsWith("https"));

      const imgUrl = isValidPic ? user.pic : defaultTextureUrl;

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

    if (groupRef.current) {
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(
        groupRef.current.children,
        true
      );

      if (intersects.length > 0) {
        document.body.style.cursor = "pointer";
      } else {
        document.body.style.cursor = "default";
      }
    }
  });

  const handlePlaneClick = (plane: AvatarPlane) => {
    console.log("Plane clicked", plane.user?.name);
  };

  return (
    <group ref={groupRef}>
      {planes.map((plane) => (
        <PlaneAvatar
          key={plane.id}
          position={plane.position}
          textureUrl={plane.textureUrl}
          user={plane.user}
          onClick={() => handlePlaneClick(plane)}
        />
      ))}
    </group>
  );
}


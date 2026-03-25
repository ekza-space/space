# ekza core
This project is built using React and R3F as front-end technologies, and Flow with Cadence to provide web3 accessibility. Users can customize their visual representation in web3 networks and see each other based on smart contract configurations.

<img src="https://ipfs.io/ipfs/Qmb64btGXcLwaW6kLJgxQYLJRV6VDsdYTcP1pys3GxsGwT" width="800">

# Configure

- Optional: `VITE_IPFS_GATEWAY` — base URL for IPFS assets (must end with `/` or it will be added). Default in code: `https://ipfs.io/ipfs/`.
- `flow emulator start -v`
- `flow project deploy`
- `flow dev-wallet`
- `yarn install`
- `yarn dev`

# Future improvements
- Currently, loading the same model twice is not possible. Although this could be a desired feature in some cases, it is not applicable in this particular scenario. Therefore, we need to find a way to utilize mesh duplicates.

- The socket server can be enhanced and optimized by reducing the unnecessary information broadcasted and handled on the client side for movement, such as nickname and avatar. After the initial transmission of this information, only the socket connection id, movement, and rotation should be sufficient.

- There is a socket-related issue where characters only load their movement for new users' windows. The mechanism should be improved to send all current users in the room, so that newcomers can see them even if they are not moving. Currently, this information is passed from the server, but for some reason, the client does not render it.

- ...

read more about [ekza project](https://ekza.io) and be the first in our [discrod](https://discord.gg/uqZkxw8M)

P.S. The project is currently in its early stages, so any assistance with code, ideas, and Discord management would be greatly appreciated.

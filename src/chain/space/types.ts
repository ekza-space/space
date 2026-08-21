/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/solana_ekza_space.json`.
 */
export type SolanaEkzaSpace = {
  "address": "2WtuXG6AX3erRp6eK5WiSTEEBec5zprQ7qLyLENfMQEH",
  "metadata": {
    "name": "solanaEkzaSpace",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "acceptAuthority",
      "docs": [
        "Accept a proposed authority transfer (step 2 of 2)."
      ],
      "discriminator": [
        107,
        86,
        198,
        91,
        33,
        12,
        107,
        160
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "newAuthority",
          "signer": true
        }
      ],
      "args": []
    },
    {
      "name": "createCollection",
      "docs": [
        "Create the verified collection NFT. Must run once before any mint."
      ],
      "discriminator": [
        156,
        251,
        92,
        54,
        233,
        2,
        16,
        82
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "collectionMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  108,
                  108,
                  101,
                  99,
                  116,
                  105,
                  111,
                  110,
                  95,
                  118,
                  49
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "collectionTokenAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "collectionMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "collectionMetadata",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "collectionMint"
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "collectionMasterEdition",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "collectionMint"
              },
              {
                "kind": "const",
                "value": [
                  101,
                  100,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "tokenMetadataProgram",
          "address": "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "initConfig",
      "docs": [
        "Initialize global config PDA. Upgrade authority only."
      ],
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "program",
          "docs": [
            "This program's own account, used to locate ProgramData."
          ],
          "address": "2WtuXG6AX3erRp6eK5WiSTEEBec5zprQ7qLyLENfMQEH"
        },
        {
          "name": "programData",
          "docs": [
            "ProgramData of this program. Required when the program is upgradeable."
          ],
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "initConfigArgs"
            }
          }
        }
      ]
    },
    {
      "name": "mintSpace",
      "docs": [
        "Mint space `space_id` as a verified 1/1 NFT in the collection."
      ],
      "discriminator": [
        196,
        160,
        103,
        106,
        139,
        158,
        77,
        209
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "spacePda",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  112,
                  97,
                  99,
                  101,
                  95,
                  118,
                  49
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "arg",
                "path": "spaceId"
              }
            ]
          }
        },
        {
          "name": "minterRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  105,
                  110,
                  116,
                  101,
                  114,
                  95,
                  118,
                  49
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "mint",
          "docs": [
            "Mint and freeze authority start as the config PDA; the master edition",
            "CPI takes both over, so nobody can ever mint a second token."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "payerTokenAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "payer"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "treasury",
          "docs": [
            "Treasury must match the one configured in `Config`."
          ],
          "writable": true
        },
        {
          "name": "metadataAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "masterEdition",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              },
              {
                "kind": "const",
                "value": [
                  101,
                  100,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "collectionMint"
        },
        {
          "name": "collectionMetadata",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "collectionMint"
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "collectionMasterEdition",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "collectionMint"
              },
              {
                "kind": "const",
                "value": [
                  101,
                  100,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "tokenMetadataProgram",
          "address": "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "spaceId",
          "type": "u32"
        }
      ]
    },
    {
      "name": "proposeAuthority",
      "docs": [
        "Propose a new config authority (step 1 of 2). `Pubkey::default()` cancels."
      ],
      "discriminator": [
        20,
        148,
        236,
        198,
        76,
        119,
        99,
        142
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "config"
          ]
        }
      ],
      "args": [
        {
          "name": "newAuthority",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "refreshSpaceMetadata",
      "docs": [
        "Authority-only: rewrite a space's Metaplex metadata from current config."
      ],
      "discriminator": [
        64,
        130,
        208,
        80,
        5,
        241,
        138,
        133
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "space",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  112,
                  97,
                  99,
                  101,
                  95,
                  118,
                  49
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "space.space_id",
                "account": "space"
              }
            ]
          }
        },
        {
          "name": "mint",
          "relations": [
            "space"
          ]
        },
        {
          "name": "metadataAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tokenMetadataProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "account",
              "path": "tokenMetadataProgram"
            }
          }
        },
        {
          "name": "tokenMetadataProgram",
          "address": "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
        }
      ],
      "args": []
    },
    {
      "name": "updateConfig",
      "docs": [
        "Update mutable parts of config."
      ],
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "config"
          ]
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "updateConfigArgs"
            }
          }
        }
      ]
    },
    {
      "name": "updateSpaceSettings",
      "docs": [
        "Update editable settings for a space."
      ],
      "discriminator": [
        195,
        21,
        21,
        11,
        198,
        77,
        183,
        192
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "space",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  112,
                  97,
                  99,
                  101,
                  95,
                  118,
                  49
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "space.space_id",
                "account": "space"
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "nftTokenAccount",
          "docs": [
            "Token account that must hold the NFT representing this space."
          ]
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "updateSpaceSettingsArgs"
            }
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "minterRecord",
      "discriminator": [
        98,
        29,
        232,
        111,
        68,
        231,
        62,
        11
      ]
    },
    {
      "name": "space",
      "discriminator": [
        120,
        45,
        163,
        4,
        216,
        104,
        38,
        215
      ]
    }
  ],
  "events": [
    {
      "name": "authorityTransferProposed",
      "discriminator": [
        103,
        244,
        27,
        116,
        177,
        4,
        100,
        119
      ]
    },
    {
      "name": "authorityTransferred",
      "discriminator": [
        245,
        109,
        179,
        54,
        135,
        92,
        22,
        64
      ]
    },
    {
      "name": "collectionCreated",
      "discriminator": [
        69,
        167,
        76,
        142,
        182,
        183,
        233,
        139
      ]
    },
    {
      "name": "configUpdated",
      "discriminator": [
        40,
        241,
        230,
        122,
        11,
        19,
        198,
        194
      ]
    },
    {
      "name": "spaceMetadataRefreshed",
      "discriminator": [
        44,
        244,
        66,
        94,
        247,
        234,
        200,
        120
      ]
    },
    {
      "name": "spaceMinted",
      "discriminator": [
        208,
        39,
        50,
        62,
        72,
        142,
        46,
        224
      ]
    },
    {
      "name": "spaceSettingsUpdated",
      "discriminator": [
        32,
        192,
        46,
        30,
        186,
        97,
        46,
        235
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "allSpacesMinted",
      "msg": "All spaces are already minted"
    },
    {
      "code": 6001,
      "name": "invalidSpaceId",
      "msg": "Invalid space id"
    },
    {
      "code": 6002,
      "name": "treasuryMismatch",
      "msg": "Treasury account does not match config"
    },
    {
      "code": 6003,
      "name": "stringTooLong",
      "msg": "String value is too long"
    },
    {
      "code": 6004,
      "name": "unauthorized",
      "msg": "unauthorized"
    },
    {
      "code": 6005,
      "name": "nftOwnershipRequired",
      "msg": "NFT ownership is required"
    },
    {
      "code": 6006,
      "name": "invalidTotalSpaces",
      "msg": "Total spaces must be greater than zero"
    },
    {
      "code": 6007,
      "name": "ownerOnlyField",
      "msg": "Only the NFT owner can update this field"
    },
    {
      "code": 6008,
      "name": "invalidNftTokenAccount",
      "msg": "Provided NFT token account does not match this space"
    },
    {
      "code": 6009,
      "name": "tooManyEditors",
      "msg": "Editor list is full"
    },
    {
      "code": 6010,
      "name": "editorAlreadyExists",
      "msg": "Editor is already allowed"
    },
    {
      "code": 6011,
      "name": "editorNotFound",
      "msg": "Editor is not allowed"
    },
    {
      "code": 6012,
      "name": "mintingPaused",
      "msg": "Minting is paused"
    },
    {
      "code": 6013,
      "name": "mintLimitReached",
      "msg": "Per-wallet mint limit reached"
    },
    {
      "code": 6014,
      "name": "invalidRoyaltyBps",
      "msg": "Royalty exceeds the allowed maximum"
    },
    {
      "code": 6015,
      "name": "invalidBaseUri",
      "msg": "Base URI must start with https:// or ipfs://"
    },
    {
      "code": 6016,
      "name": "collectionAlreadyCreated",
      "msg": "Collection has already been created"
    },
    {
      "code": 6017,
      "name": "collectionNotCreated",
      "msg": "Collection has not been created yet"
    },
    {
      "code": 6018,
      "name": "collectionMismatch",
      "msg": "Collection accounts do not match config"
    },
    {
      "code": 6019,
      "name": "notUpgradeAuthority",
      "msg": "Signer is not the program upgrade authority"
    },
    {
      "code": 6020,
      "name": "invalidProgramData",
      "msg": "Program data account is missing or invalid"
    },
    {
      "code": 6021,
      "name": "noPendingAuthority",
      "msg": "No pending authority transfer"
    },
    {
      "code": 6022,
      "name": "notPendingAuthority",
      "msg": "Signer is not the pending authority"
    }
  ],
  "types": [
    {
      "name": "authorityTransferProposed",
      "docs": [
        "Emitted when an authority transfer is proposed."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "current",
            "type": "pubkey"
          },
          {
            "name": "pending",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "authorityTransferred",
      "docs": [
        "Emitted when an authority transfer is accepted."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "previous",
            "type": "pubkey"
          },
          {
            "name": "current",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "collectionCreated",
      "docs": [
        "Emitted when the collection NFT is created."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "collectionMint",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "config",
      "docs": [
        "Global configuration PDA."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "Authority allowed to update config and manage the collection."
            ],
            "type": "pubkey"
          },
          {
            "name": "pendingAuthority",
            "docs": [
              "Proposed new authority (two-step transfer). `Pubkey::default()` when none."
            ],
            "type": "pubkey"
          },
          {
            "name": "treasury",
            "docs": [
              "Treasury that receives SOL from mints and secondary royalties."
            ],
            "type": "pubkey"
          },
          {
            "name": "collectionMint",
            "docs": [
              "Verified collection mint. `Pubkey::default()` until `create_collection`."
            ],
            "type": "pubkey"
          },
          {
            "name": "totalSpaces",
            "docs": [
              "Total number of available spaces."
            ],
            "type": "u32"
          },
          {
            "name": "mintedSpaces",
            "docs": [
              "Number of already minted spaces."
            ],
            "type": "u32"
          },
          {
            "name": "priceLamports",
            "docs": [
              "Price per space in lamports."
            ],
            "type": "u64"
          },
          {
            "name": "royaltyBps",
            "docs": [
              "Secondary-sale royalty in basis points."
            ],
            "type": "u16"
          },
          {
            "name": "maxPerWallet",
            "docs": [
              "Max mints per wallet. 0 = unlimited."
            ],
            "type": "u16"
          },
          {
            "name": "paused",
            "docs": [
              "Emergency stop for minting."
            ],
            "type": "bool"
          },
          {
            "name": "baseUri",
            "docs": [
              "Metadata base URI. Space #N resolves to `{base_uri}{N}.json`."
            ],
            "type": "string"
          },
          {
            "name": "bump",
            "docs": [
              "Bump for config PDA."
            ],
            "type": "u8"
          },
          {
            "name": "reserved",
            "docs": [
              "Reserved for future extensions."
            ],
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          }
        ]
      }
    },
    {
      "name": "configUpdated",
      "docs": [
        "Emitted when config is updated."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "priceLamports",
            "type": "u64"
          },
          {
            "name": "treasury",
            "type": "pubkey"
          },
          {
            "name": "paused",
            "type": "bool"
          },
          {
            "name": "maxPerWallet",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "initConfigArgs",
      "docs": [
        "Arguments for `init_config`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "totalSpaces",
            "type": "u32"
          },
          {
            "name": "priceLamports",
            "type": "u64"
          },
          {
            "name": "treasury",
            "type": "pubkey"
          },
          {
            "name": "royaltyBps",
            "type": "u16"
          },
          {
            "name": "maxPerWallet",
            "type": "u16"
          },
          {
            "name": "baseUri",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "minterRecord",
      "docs": [
        "Per-wallet mint counter, used to enforce `Config::max_per_wallet`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "minted",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "space",
      "docs": [
        "Per-space PDA with settings and metadata."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spaceId",
            "docs": [
              "Unique space id (1..=total_spaces)."
            ],
            "type": "u32"
          },
          {
            "name": "mint",
            "docs": [
              "NFT mint that represents this space."
            ],
            "type": "pubkey"
          },
          {
            "name": "owner",
            "docs": [
              "Last known holder of the NFT. Synced on every owner action."
            ],
            "type": "pubkey"
          },
          {
            "name": "name",
            "docs": [
              "Human-readable name of the space."
            ],
            "type": "string"
          },
          {
            "name": "spaceConfigUri",
            "docs": [
              "Off-chain config URI for this space (e.g. IPFS)."
            ],
            "type": "string"
          },
          {
            "name": "isOpen",
            "docs": [
              "Whether other users can enter this space."
            ],
            "type": "bool"
          },
          {
            "name": "editors",
            "docs": [
              "Explicit editor allowlist for shared room state updates.",
              "Cleared automatically when the NFT changes hands."
            ],
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "bump",
            "docs": [
              "Bump for space PDA."
            ],
            "type": "u8"
          },
          {
            "name": "reserved",
            "docs": [
              "Reserved for future extensions."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "spaceMetadataRefreshed",
      "docs": [
        "Emitted when a space's on-chain metadata URI is refreshed by the authority."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spaceId",
            "type": "u32"
          },
          {
            "name": "uri",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "spaceMinted",
      "docs": [
        "Emitted when new space is minted."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spaceId",
            "type": "u32"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "priceLamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "spaceSettingsUpdated",
      "docs": [
        "Emitted when space settings are updated."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spaceId",
            "type": "u32"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "by",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "updateConfigArgs",
      "docs": [
        "Arguments for `update_config`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "newPriceLamports",
            "type": {
              "option": "u64"
            }
          },
          {
            "name": "newTreasury",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "paused",
            "type": {
              "option": "bool"
            }
          },
          {
            "name": "maxPerWallet",
            "type": {
              "option": "u16"
            }
          },
          {
            "name": "baseUri",
            "docs": [
              "Applies to future mints and `refresh_space_metadata` only."
            ],
            "type": {
              "option": "string"
            }
          }
        ]
      }
    },
    {
      "name": "updateSpaceSettingsArgs",
      "docs": [
        "Arguments for `update_space_settings`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "name",
            "type": {
              "option": "string"
            }
          },
          {
            "name": "spaceConfigUri",
            "type": {
              "option": "string"
            }
          },
          {
            "name": "isOpen",
            "type": {
              "option": "bool"
            }
          },
          {
            "name": "addEditor",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "removeEditor",
            "type": {
              "option": "pubkey"
            }
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "collectionSeed",
      "docs": [
        "Seed for the collection mint PDA (one per config)."
      ],
      "type": "bytes",
      "value": "[99, 111, 108, 108, 101, 99, 116, 105, 111, 110, 95, 118, 49]"
    },
    {
      "name": "configSeed",
      "docs": [
        "Seed for global config PDA."
      ],
      "type": "bytes",
      "value": "[99, 111, 110, 102, 105, 103]"
    },
    {
      "name": "minterSeed",
      "docs": [
        "Seed for per-wallet mint counters."
      ],
      "type": "bytes",
      "value": "[109, 105, 110, 116, 101, 114, 95, 118, 49]"
    },
    {
      "name": "spaceSeedRoot",
      "docs": [
        "Seed root for all space PDAs.",
        "Versioned so we can change layout in the future if needed."
      ],
      "type": "bytes",
      "value": "[115, 112, 97, 99, 101, 95, 118, 49]"
    }
  ]
};
